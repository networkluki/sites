"""Unit tests for scripts/sites.py. Run: python3 -m unittest discover -s tests"""

from __future__ import annotations

import datetime as dt
import io
import json
import shutil
import sys
import tempfile
import threading
import unittest
import unittest.mock
import urllib.error
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "scripts"))

import sites  # noqa: E402

VALID_META = {
    "title": "Demo",
    "description": "A demo site.",
    "status": "wip",
    "tags": ["css", "grid"],
    "created": "2026-01-31",
}


class TempRepo(unittest.TestCase):
    """Each test gets a scratch repository with the real templates and dashboard entry."""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        shutil.copytree(REPO / "templates", self.root / "templates")
        shutil.copy(REPO / "index.html", self.root / "index.html")
        (self.root / "sites").mkdir()
        self.layout = sites.Layout(self.root)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def new(self, slug: str = "demo", **kwargs) -> Path:
        kwargs.setdefault("today", dt.date(2026, 1, 31))
        return sites.create_site(self.layout, slug, **kwargs)

    def build(self) -> int:
        return sites.build_manifest(self.layout, out=io.StringIO(), err=io.StringIO())

    def check(self, *slugs: str, strict: bool = False) -> tuple[int, str]:
        out = io.StringIO()
        code = sites.run_check(self.layout, list(slugs), strict, out=out)
        return code, out.getvalue()


class PublishingTests(unittest.TestCase):
    """The real repository as GitHub Pages publishes it."""

    def test_underscore_folders_are_published(self) -> None:
        # GitHub Pages runs Jekyll unless .nojekyll exists, and Jekyll leaves out every folder
        # whose name starts with "_". Sites load their shared files from sites/_kit/, so without
        # this file they are published without styles and scripts.
        shared = [p.name for p in (REPO / "sites").iterdir() if p.is_dir() and p.name.startswith("_")]
        if shared:
            self.assertTrue((REPO / ".nojekyll").is_file(), f".nojekyll is missing but sites/ has {shared}")

    def test_kit_sites_carry_current_version_tokens(self) -> None:
        # The published site lets browsers keep CSS and JavaScript for hours, so a changed file
        # needs a changed address. scripts/stamp_assets.py --write updates the tokens.
        import stamp_assets

        stale = []
        for folder in stamp_assets.kit_sites():
            for html in sorted(folder.rglob("*.html")):
                before, after = stamp_assets.stamp(html)
                if before != after:
                    stale.append(str(html.relative_to(REPO)))
        self.assertEqual(stale, [], "run: python3 scripts/stamp_assets.py --write")
        self.assertGreater(len(stamp_assets.kit_sites()), 0)


class ValidateMetaTests(unittest.TestCase):
    def test_valid(self) -> None:
        meta, errors, warnings = sites.validate_meta(VALID_META)
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])
        self.assertEqual(meta, VALID_META)

    def test_invalid_fields(self) -> None:
        cases = {
            "title": "",
            "status": "finished",
            "tags": ["Bad Tag"],
            "created": "2026-02-30",
            "description": 42,
        }
        for key, value in cases.items():
            with self.subTest(key=key):
                _, errors, _ = sites.validate_meta({**VALID_META, key: value})
                self.assertTrue(errors, f"expected an error for {key}={value!r}")

    def test_limits(self) -> None:
        _, errors, _ = sites.validate_meta({**VALID_META, "title": "x" * (sites.MAX_TITLE + 1)})
        self.assertTrue(errors)
        _, errors, _ = sites.validate_meta({**VALID_META, "tags": [f"t{i}" for i in range(sites.MAX_TAGS + 1)]})
        self.assertTrue(errors)
        _, errors, _ = sites.validate_meta({**VALID_META, "tags": ["a", "a"]})
        self.assertTrue(errors)

    def test_unknown_key_is_warning(self) -> None:
        _, errors, warnings = sites.validate_meta({**VALID_META, "colour": "red"})
        self.assertEqual(errors, [])
        self.assertEqual(len(warnings), 1)

    def test_not_an_object(self) -> None:
        _, errors, _ = sites.validate_meta(["title"])
        self.assertTrue(errors)


class CreateSiteTests(TempRepo):
    def test_scaffold(self) -> None:
        dest = self.new(title="Demo", tags=["css"])
        self.assertTrue((dest / "index.html").is_file())
        meta = json.loads((dest / "site.json").read_text())
        self.assertEqual(meta["title"], "Demo")
        self.assertEqual(meta["created"], "2026-01-31")
        self.assertNotIn("{{", (dest / "index.html").read_text())
        self.assertEqual([p.name for p in self.layout.sites.iterdir()], ["demo"])  # no staging leftovers

    def test_title_is_html_escaped(self) -> None:
        dest = self.new(title='<script>alert("x")</script>')
        page = (dest / "index.html").read_text()
        self.assertNotIn("<script>alert", page)
        self.assertIn("&lt;script&gt;", page)

    def test_rejects_bad_input(self) -> None:
        for slug in ("Bad", "-x", "x-", "../escape", "a/b", "", "a" * 49):
            with self.subTest(slug=slug), self.assertRaises(sites.UsageError):
                self.new(slug)
        with self.assertRaises(sites.UsageError):
            self.new(template="../templates")
        with self.assertRaises(sites.UsageError):
            self.new(template="missing")
        self.assertFalse((self.root.parent / "escape").exists())

    def test_rejects_existing(self) -> None:
        self.new()
        with self.assertRaises(sites.UsageError):
            self.new()

    def test_scaffold_passes_strict_check(self) -> None:
        self.new()
        self.assertEqual(self.build(), 0)
        code, output = self.check(strict=True)
        self.assertEqual(code, 0, output)


class ManifestTests(TempRepo):
    def test_build_and_skip_private_folders(self) -> None:
        self.new("b-site")
        self.new("a-site")
        (self.layout.sites / "_drafts").mkdir()
        (self.layout.sites / ".cache").mkdir()
        self.assertEqual(self.build(), 0)
        manifest = json.loads(self.layout.manifest.read_text())
        self.assertEqual([s["slug"] for s in manifest["sites"]], ["a-site", "b-site"])
        self.assertEqual(manifest["sites"][0]["path"], "sites/a-site/")

    def test_refuses_to_write_with_invalid_site(self) -> None:
        self.new()
        bad = self.layout.sites / "broken"
        bad.mkdir()
        (bad / "index.html").write_text("<!DOCTYPE html>")
        (bad / "site.json").write_text("{not json")
        self.assertEqual(self.build(), 1)
        self.assertFalse(self.layout.manifest.exists())

    def test_stale_manifest_fails_check(self) -> None:
        self.new()
        code, output = self.check()
        self.assertEqual(code, 1)
        self.assertIn("manifest.json", output)
        self.build()
        self.assertEqual(self.check()[0], 0)


class CheckTests(TempRepo):
    def setUp(self) -> None:
        super().setUp()
        self.site = self.new()
        self.build()

    def write(self, name: str, content: str) -> None:
        (self.site / name).write_text(content)

    def test_broken_reference(self) -> None:
        page = (self.site / "index.html").read_text().replace("style.css", "missing.css")
        self.write("index.html", page)
        code, output = self.check("demo")
        self.assertEqual(code, 1)
        self.assertIn("broken reference 'missing.css'", output)

    def test_reference_outside_repo(self) -> None:
        self.write("extra.html", '<!DOCTYPE html><html lang="en"><a href="../../../../etc/passwd">x</a></html>')
        code, output = self.check("demo")
        self.assertEqual(code, 1)
        self.assertIn("outside the repository", output)

    def test_css_url_with_line_number(self) -> None:
        self.write("style.css", "body {}\n/* url(ignored.png) */\n.hero { background: url('img/hero.png'); }\n")
        code, output = self.check("demo")
        self.assertEqual(code, 1)
        self.assertIn("sites/demo/style.css:3: error: broken reference 'img/hero.png'", output)
        self.assertNotIn("ignored.png", output)

    def test_external_script_is_warning(self) -> None:
        page = (self.site / "index.html").read_text().replace(
            "</head>", '<script src="https://cdn.example.com/x.js"></script></head>'
        )
        self.write("index.html", page)
        self.assertEqual(self.check("demo")[0], 0)
        code, output = self.check("demo", strict=True)
        self.assertEqual(code, 1)
        self.assertIn("external resource", output)

    def test_missing_head_basics_are_warnings(self) -> None:
        self.write("index.html", "<p>bare</p>")
        code, output = self.check("demo", strict=True)
        self.assertEqual(code, 1)
        for text in ("DOCTYPE", "lang", "charset", "viewport", "<title>"):
            self.assertIn(text, output)

    def test_unknown_slug(self) -> None:
        with self.assertRaises(sites.UsageError):
            self.check("nope")


class DevServerTests(TempRepo):
    def setUp(self) -> None:
        super().setUp()
        self.new()
        (self.root / ".git").mkdir()
        (self.root / ".git" / "config").write_text("secret")
        quiet = unittest.mock.patch.object(sites.DevRequestHandler, "log_message", lambda *args: None)
        quiet.start()
        self.addCleanup(quiet.stop)
        self.server = sites.make_server(self.layout, "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        super().tearDown()

    def get(self, path: str) -> tuple[int, bytes, dict]:
        try:
            with urllib.request.urlopen(self.base + path, timeout=5) as res:
                return res.status, res.read(), dict(res.headers)
        except urllib.error.HTTPError as exc:
            return exc.code, exc.read(), dict(exc.headers)

    def test_live_manifest(self) -> None:
        # No manifest file on disk: the server generates it from the folders.
        self.assertFalse(self.layout.manifest.exists())
        status, body, headers = self.get("/sites/manifest.json")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Cache-Control"), "no-store")
        self.assertEqual([s["slug"] for s in json.loads(body)["sites"]], ["demo"])

    def test_serves_dashboard_and_site(self) -> None:
        self.assertEqual(self.get("/")[0], 200)
        self.assertEqual(self.get("/sites/demo/")[0], 200)

    def test_wasm_mime_type(self) -> None:
        # Browsers refuse to stream-compile WebAssembly served as anything else.
        (self.layout.sites / "demo" / "engine.wasm").write_bytes(b"\0asm\x01\0\0\0")
        status, _, headers = self.get("/sites/demo/engine.wasm")
        self.assertEqual(status, 200)
        self.assertEqual({k.lower(): v for k, v in headers.items()}.get("content-type"), "application/wasm")

    def test_blocks_dotfiles(self) -> None:
        for path in ("/.git/config", "/%2egit/config", "/sites/../.git/config"):
            with self.subTest(path=path):
                status, body, _ = self.get(path)
                self.assertEqual(status, 404)
                self.assertNotIn(b"secret", body)


if __name__ == "__main__":
    unittest.main()
