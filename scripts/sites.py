#!/usr/bin/env python3
"""Manage the practice sites under sites/.

Every site lives in its own folder, sites/<slug>/, with an index.html and a
site.json holding its metadata. The dashboard (index.html in the repository
root) reads sites/manifest.json, which this tool generates from those folders.

Commands:
  new SLUG      scaffold a site from a template and rebuild the manifest
  list          print all sites
  build         regenerate sites/manifest.json
  check [SLUG]  validate metadata, HTML and local references (all sites by default)
  serve         local dev server (no caching, live manifest)

Standard library only; requires Python 3.9+.
"""

from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import html
import ipaddress
import json
import os
import re
import shutil
import sys
import tempfile
from dataclasses import dataclass, field
from functools import partial
from html.parser import HTMLParser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Iterator
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$")
TAG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
STATUSES = ("idea", "wip", "done", "archived")
META_KEYS = ("title", "description", "status", "tags", "created")
MAX_TITLE = 80
MAX_DESCRIPTION = 280
MAX_TAGS = 10
MAX_PARSE_BYTES = 2 * 1024 * 1024
MANIFEST_VERSION = 1
SKIP_DIRS = {"node_modules", "__pycache__"}

CSS_URL_RE = re.compile(r"""url\(\s*(['"]?)(.*?)\1\s*\)""", re.IGNORECASE | re.DOTALL)
CSS_IMPORT_RE = re.compile(r"""@import\s+(['"])(.*?)\1""", re.IGNORECASE)
CSS_COMMENT_RE = re.compile(r"/\*.*?\*/", re.DOTALL)
IGNORED_SCHEMES = {"mailto", "tel", "sms", "data", "blob", "about"}


class UsageError(Exception):
    """Invalid input from the command line."""


@dataclass
class Layout:
    """Filesystem locations, parameterised so tests can use a temporary tree."""

    root: Path

    @property
    def sites(self) -> Path:
        return self.root / "sites"

    @property
    def templates(self) -> Path:
        return self.root / "templates"

    @property
    def manifest(self) -> Path:
        return self.sites / "manifest.json"


@dataclass
class Finding:
    level: str  # "error" or "warning"
    location: str
    message: str

    def __str__(self) -> str:
        return f"{self.location}: {self.level}: {self.message}"


@dataclass
class Site:
    slug: str
    path: Path
    meta: dict | None = None
    findings: list[Finding] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not any(f.level == "error" for f in self.findings)

    def error(self, location: str, message: str) -> None:
        self.findings.append(Finding("error", location, message))

    def warn(self, location: str, message: str) -> None:
        self.findings.append(Finding("warning", location, message))


def rel(layout: Layout, path: Path) -> str:
    try:
        return path.relative_to(layout.root).as_posix()
    except ValueError:
        return str(path)


# ---------------------------------------------------------------------------
# Metadata
# ---------------------------------------------------------------------------


def validate_meta(data: object) -> tuple[dict, list[str], list[str]]:
    """Validate a parsed site.json. Returns (clean metadata, errors, warnings)."""
    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(data, dict):
        return {}, ["site.json must contain a JSON object"], []

    for key in sorted(set(data) - set(META_KEYS)):
        warnings.append(f"unknown key {key!r} (allowed: {', '.join(META_KEYS)})")

    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        errors.append("'title' must be a non-empty string")
    elif len(title) > MAX_TITLE:
        errors.append(f"'title' is longer than {MAX_TITLE} characters")

    description = data.get("description", "")
    if not isinstance(description, str):
        errors.append("'description' must be a string")
    elif len(description) > MAX_DESCRIPTION:
        errors.append(f"'description' is longer than {MAX_DESCRIPTION} characters")

    status = data.get("status")
    if status not in STATUSES:
        errors.append(f"'status' must be one of: {', '.join(STATUSES)}")

    tags = data.get("tags", [])
    if not isinstance(tags, list):
        errors.append("'tags' must be a list of strings")
        tags = []
    else:
        if len(tags) > MAX_TAGS:
            errors.append(f"'tags' has more than {MAX_TAGS} entries")
        for tag in tags:
            if not isinstance(tag, str) or not TAG_RE.match(tag):
                errors.append(f"invalid tag {tag!r} (lowercase a-z, 0-9 and '-', max 32 chars)")
        if len(set(map(str, tags))) != len(tags):
            errors.append("'tags' contains duplicates")

    created = data.get("created")
    if not isinstance(created, str) or not DATE_RE.match(created):
        errors.append("'created' must be a date in YYYY-MM-DD format")
    else:
        try:
            dt.date.fromisoformat(created)
        except ValueError:
            errors.append(f"'created' is not a valid date: {created!r}")

    if errors:
        return {}, errors, warnings
    clean = {
        "title": title.strip(),
        "description": description.strip(),
        "status": status,
        "tags": list(tags),
        "created": created,
    }
    return clean, errors, warnings


def load_site(layout: Layout, path: Path) -> Site:
    """Load and validate the metadata of one site folder (no HTML checks)."""
    site = Site(slug=path.name, path=path)
    loc = rel(layout, path)
    if not SLUG_RE.match(path.name):
        site.error(loc, "folder name must be a slug: lowercase a-z, 0-9 and '-', 1-48 chars")
    if not (path / "index.html").is_file():
        site.error(loc, "missing index.html")

    meta_path = path / "site.json"
    meta_loc = rel(layout, meta_path)
    try:
        raw = json.loads(meta_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        site.error(meta_loc, "missing site.json")
        return site
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        site.error(meta_loc, f"cannot read site.json: {exc}")
        return site

    meta, errors, warnings = validate_meta(raw)
    for message in errors:
        site.error(meta_loc, message)
    for message in warnings:
        site.warn(meta_loc, message)
    if not errors:
        site.meta = meta
    return site


def discover(layout: Layout) -> list[Site]:
    """All site folders, sorted by slug. Names starting with '.' or '_' are ignored."""
    if not layout.sites.is_dir():
        return []
    folders = sorted(
        p
        for p in layout.sites.iterdir()
        if p.is_dir() and not p.is_symlink() and not p.name.startswith((".", "_"))
    )
    return [load_site(layout, p) for p in folders]


# ---------------------------------------------------------------------------
# Manifest
# ---------------------------------------------------------------------------


def manifest_for(sites: list[Site]) -> dict:
    entries = []
    for site in sites:
        if site.meta is None or not site.ok:
            continue
        entries.append({"slug": site.slug, "path": f"sites/{site.slug}/", **site.meta})
    return {"version": MANIFEST_VERSION, "sites": entries}


def render_manifest(manifest: dict) -> str:
    return json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"


def write_atomic(path: Path, content: str, mode: int = 0o644) -> None:
    """Write via a temporary file in the same directory, then rename over the target."""
    fd, tmp = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise


def build_manifest(layout: Layout, out=sys.stdout, err=sys.stderr) -> int:
    """Regenerate the manifest. Refuses to write if any site has errors."""
    sites = discover(layout)
    failed = [s for s in sites if not s.ok]
    for site in sites:
        for finding in site.findings:
            print(finding, file=err)
    if failed:
        names = ", ".join(s.slug for s in failed)
        print(f"manifest not written: fix the errors in: {names}", file=err)
        return 1
    content = render_manifest(manifest_for(sites))
    current = layout.manifest.read_text(encoding="utf-8") if layout.manifest.is_file() else None
    if content == current:
        print(f"{rel(layout, layout.manifest)} is up to date ({len(sites)} site(s))", file=out)
        return 0
    write_atomic(layout.manifest, content)
    print(f"wrote {rel(layout, layout.manifest)} ({len(sites)} site(s))", file=out)
    return 0


# ---------------------------------------------------------------------------
# HTML / CSS reference checks
# ---------------------------------------------------------------------------


class _PageParser(HTMLParser):
    """Collects document metadata and every URL-bearing attribute."""

    URL_ATTRS = ("href", "src", "poster", "data", "action")

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.lang: str | None = None
        self.title: str | None = None
        self.charset = False
        self.viewport = False
        self.refs: list[tuple[str, str, str, int]] = []  # (tag, rel, url, line)
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k: (v or "") for k, v in attrs}
        line = self.getpos()[0]
        if tag == "html":
            self.lang = a.get("lang", "").strip() or None
        elif tag == "title":
            self._in_title = True
            self.title = self.title or ""
        elif tag == "meta":
            if "charset" in a:
                self.charset = True
            if a.get("http-equiv", "").lower() == "content-type" and "charset=" in a.get("content", "").lower():
                self.charset = True
            if a.get("name", "").lower() == "viewport":
                self.viewport = True
        rel_attr = a.get("rel", "").lower()
        for attr in self.URL_ATTRS:
            if a.get(attr, "").strip():
                self.refs.append((tag, rel_attr, a[attr].strip(), line))
        if a.get("srcset", "").strip():
            for candidate in a["srcset"].split(","):
                url = candidate.strip().split(" ")[0]
                if url:
                    self.refs.append((tag, rel_attr, url, line))

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title = (self.title or "") + data


def _is_resource(tag: str, rel_attr: str) -> bool:
    """True when the browser loads the URL as part of rendering the page."""
    if tag == "a" or tag == "area" or tag == "form":
        return False
    if tag == "link":
        return any(r in rel_attr.split() for r in ("stylesheet", "icon", "preload", "modulepreload", "manifest"))
    return True


def check_ref(layout: Layout, site: Site, source: Path, line: int, url: str, resource: bool) -> None:
    loc = f"{rel(layout, source)}:{line}"
    if url.startswith("#"):
        return
    parts = urlsplit(url)
    scheme = parts.scheme.lower()
    if url.startswith("//") or scheme in ("http", "https"):
        if resource:
            site.warn(loc, f"external resource {url!r}: the site depends on a third party and the template CSP blocks it")
        return
    if scheme in IGNORED_SCHEMES:
        return
    if scheme == "javascript":
        site.warn(loc, "javascript: URL; use an event listener in a script file instead")
        return
    if scheme:
        site.warn(loc, f"unrecognised URL scheme {scheme!r}")
        return

    path = unquote(parts.path)
    if not path:
        return  # query-only reference to the current document
    if path.startswith("/"):
        site.warn(loc, f"root-relative URL {url!r} breaks when the repo is served from a subpath; use a relative path")
        base, path = layout.root, path.lstrip("/")
    else:
        base = source.parent

    target = (base / path).resolve()
    root = layout.root.resolve()
    if target != root and root not in target.parents:
        site.error(loc, f"{url!r} points outside the repository")
        return
    if target.is_dir():
        target = target / "index.html"
    if not target.is_file():
        site.error(loc, f"broken reference {url!r} (no file at {rel(layout, target)})")
        return
    site_root = site.path.resolve()
    if resource and site_root not in target.parents:
        site.warn(loc, f"{url!r} loads a file outside this site's folder; keep sites self-contained")


def _read_text(site: Site, layout: Layout, path: Path) -> str | None:
    try:
        if path.stat().st_size > MAX_PARSE_BYTES:
            site.warn(rel(layout, path), f"larger than {MAX_PARSE_BYTES} bytes, not parsed")
            return None
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        site.error(rel(layout, path), "not valid UTF-8")
    except OSError as exc:
        site.error(rel(layout, path), f"cannot read: {exc}")
    return None


def check_html(layout: Layout, site: Site, path: Path) -> None:
    text = _read_text(site, layout, path)
    if text is None:
        return
    parser = _PageParser()
    parser.feed(text)
    parser.close()
    loc = rel(layout, path)
    if not text.lstrip()[:15].lower().startswith("<!doctype html"):
        site.warn(loc, "missing <!DOCTYPE html>")
    if parser.lang is None:
        site.warn(loc, "missing lang attribute on <html>")
    if not parser.charset:
        site.warn(loc, 'missing <meta charset="utf-8">')
    if not parser.viewport:
        site.warn(loc, "missing <meta name=\"viewport\">; the page will not scale on phones")
    if not (parser.title or "").strip():
        site.warn(loc, "missing or empty <title>")
    for tag, rel_attr, url, line in parser.refs:
        check_ref(layout, site, path, line, url, _is_resource(tag, rel_attr))


def check_css(layout: Layout, site: Site, path: Path) -> None:
    text = _read_text(site, layout, path)
    if text is None:
        return
    # Blank out comments but keep newlines so line numbers stay correct.
    text = CSS_COMMENT_RE.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), text)
    for regex in (CSS_URL_RE, CSS_IMPORT_RE):
        for match in regex.finditer(text):
            url = match.group(2).strip()
            if url:
                line = text.count("\n", 0, match.start()) + 1
                check_ref(layout, site, path, line, url, resource=True)


def site_files(site: Site) -> Iterator[Path]:
    for dirpath, dirnames, filenames in os.walk(site.path, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d not in SKIP_DIRS)
        for name in sorted(filenames):
            yield Path(dirpath) / name


def check_site(layout: Layout, site: Site) -> None:
    for path in site_files(site):
        suffix = path.suffix.lower()
        if suffix in (".html", ".htm"):
            check_html(layout, site, path)
        elif suffix == ".css":
            check_css(layout, site, path)


def run_check(layout: Layout, slugs: list[str], strict: bool, out=sys.stdout) -> int:
    sites = discover(layout)
    by_slug = {s.slug: s for s in sites}
    unknown = [s for s in slugs if s not in by_slug]
    if unknown:
        raise UsageError(f"unknown site(s): {', '.join(unknown)}")
    selected = [by_slug[s] for s in slugs] if slugs else sites

    for site in selected:
        check_site(layout, site)

    findings = [f for s in selected for f in s.findings]
    if not slugs:
        expected = render_manifest(manifest_for(sites))
        current = layout.manifest.read_text(encoding="utf-8") if layout.manifest.is_file() else None
        if current != expected and all(s.ok for s in sites):
            findings.append(Finding(
                "error", rel(layout, layout.manifest),
                "out of date; run: python3 scripts/sites.py build",
            ))

    for finding in findings:
        print(finding, file=out)
    errors = sum(f.level == "error" for f in findings)
    warnings = len(findings) - errors
    failed = errors > 0 or (strict and warnings > 0)
    verdict = "FAIL" if failed else "OK"
    print(f"{verdict}: {len(selected)} site(s) checked, {errors} error(s), {warnings} warning(s)", file=out)
    return 1 if failed else 0


# ---------------------------------------------------------------------------
# Scaffolding
# ---------------------------------------------------------------------------


def parse_tags(value: str | None) -> list[str]:
    if not value:
        return []
    return [t.strip().lower() for t in value.split(",") if t.strip()]


def create_site(
    layout: Layout,
    slug: str,
    title: str | None = None,
    description: str = "",
    tags: list[str] | None = None,
    status: str = "wip",
    template: str = "basic",
    today: dt.date | None = None,
) -> Path:
    if not SLUG_RE.match(slug):
        raise UsageError(f"invalid slug {slug!r}: use lowercase a-z, 0-9 and '-', 1-48 chars, no leading/trailing '-'")
    if not SLUG_RE.match(template):
        raise UsageError(f"invalid template name {template!r}")
    template_dir = layout.templates / template
    if not template_dir.is_dir():
        available = sorted(p.name for p in layout.templates.iterdir() if p.is_dir()) if layout.templates.is_dir() else []
        raise UsageError(f"unknown template {template!r} (available: {', '.join(available) or 'none'})")
    dest = layout.sites / slug
    if dest.exists():
        raise UsageError(f"{rel(layout, dest)} already exists")

    meta_in = {
        "title": (title or slug.replace("-", " ").capitalize()).strip(),
        "description": description.strip(),
        "status": status,
        "tags": tags or [],
        "created": (today or dt.date.today()).isoformat(),
    }
    meta, errors, _ = validate_meta(meta_in)
    if errors:
        raise UsageError("; ".join(errors))

    replacements = {
        "{{TITLE}}": html.escape(meta["title"], quote=True),
        "{{DESCRIPTION}}": html.escape(meta["description"], quote=True),
        "{{SLUG}}": slug,
    }

    layout.sites.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=f".new-{slug}-", dir=layout.sites))
    try:
        shutil.copytree(template_dir, staging, dirs_exist_ok=True, symlinks=False)
        for path in staging.rglob("*.html"):
            text = path.read_text(encoding="utf-8")
            for placeholder, value in replacements.items():
                text = text.replace(placeholder, value)
            path.write_text(text, encoding="utf-8")
        (staging / "site.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        os.chmod(staging, 0o755)
        os.rename(staging, dest)  # atomic on the same filesystem; fails if dest appeared meanwhile
    except BaseException:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return dest


# ---------------------------------------------------------------------------
# Dev server
# ---------------------------------------------------------------------------


class DevRequestHandler(SimpleHTTPRequestHandler):
    """Static file handler for local development.

    - never caches, so edits show up on reload
    - serves sites/manifest.json generated on the fly from the site folders
    - refuses dotfiles and dot-directories (.git, .github, .env, ...)
    """

    layout: Layout
    quiet = False
    # Browsers only compile WebAssembly from a response labelled application/wasm; do not
    # leave that to the platform's MIME table.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm"}

    def log_request(self, code: int | str = "-", size: int | str = "-") -> None:
        if not self.quiet:  # errors still go through log_error
            super().log_request(code, size)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def _blocked(self) -> bool:
        path = unquote(urlsplit(self.path).path)
        return any(part.startswith(".") for part in path.split("/") if part) or "node_modules" in path.split("/")

    def _send_manifest(self, head_only: bool) -> None:
        sites = discover(self.layout)
        for site in sites:
            for finding in site.findings:
                if finding.level == "error":
                    self.log_message("manifest: %s", finding)
        body = render_manifest(manifest_for(sites)).encode("utf-8")
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def _handle(self, head_only: bool) -> None:
        if self._blocked():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if urlsplit(self.path).path == "/sites/manifest.json":
            self._send_manifest(head_only)
            return
        if head_only:
            super().do_HEAD()
        else:
            super().do_GET()

    def do_GET(self) -> None:  # noqa: N802 (http.server naming)
        self._handle(head_only=False)

    def do_HEAD(self) -> None:  # noqa: N802
        self._handle(head_only=True)


def make_server(layout: Layout, host: str, port: int, quiet: bool = False) -> ThreadingHTTPServer:
    handler = type("Handler", (DevRequestHandler,), {"layout": layout, "quiet": quiet})
    return ThreadingHTTPServer((host, port), partial(handler, directory=str(layout.root)))


def serve(layout: Layout, host: str, port: int, quiet: bool = False) -> int:
    try:
        loopback = ipaddress.ip_address(host).is_loopback
    except ValueError:
        loopback = host == "localhost"
    if not loopback:
        print(
            f"warning: binding to {host}: the dev server is reachable from the network. "
            "It is not hardened for exposure; prefer 127.0.0.1 and an SSH tunnel.",
            file=sys.stderr,
        )
    try:
        server = make_server(layout, host, port, quiet)
    except OSError as exc:
        print(f"error: cannot listen on {host}:{port}: {exc}", file=sys.stderr)
        return 1
    shown_host = f"[{host}]" if ":" in host else host
    print(f"Dashboard: http://{shown_host}:{server.server_address[1]}/  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        server.server_close()
    return 0


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def cmd_list(layout: Layout) -> int:
    sites = discover(layout)
    if not sites:
        print("no sites yet; create one with: python3 scripts/sites.py new my-site")
        return 0
    width = max(len(s.slug) for s in sites)
    for site in sites:
        if site.meta:
            m = site.meta
            print(f"{site.slug:<{width}}  {m['status']:<8}  {m['created']}  {m['title']}")
        else:
            print(f"{site.slug:<{width}}  {'INVALID':<8}  run: python3 scripts/sites.py check {site.slug}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sites.py", description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)

    p_new = sub.add_parser("new", help="create a site from a template")
    p_new.add_argument("slug", help="folder name, e.g. landing-page")
    p_new.add_argument("--title", help="display title (default: derived from slug)")
    p_new.add_argument("--description", default="", help=f"short description (max {MAX_DESCRIPTION} chars)")
    p_new.add_argument("--tags", help="comma-separated tags, e.g. css,grid")
    p_new.add_argument("--status", choices=STATUSES, default="wip")
    p_new.add_argument("--template", default="basic", help="folder under templates/ (default: basic)")

    sub.add_parser("list", help="list sites")
    sub.add_parser("build", help="regenerate sites/manifest.json")

    p_check = sub.add_parser("check", help="validate sites (all by default)")
    p_check.add_argument("slugs", nargs="*", metavar="SLUG")
    p_check.add_argument("--strict", action="store_true", help="treat warnings as failures")

    p_serve = sub.add_parser("serve", help="run the local dev server")
    p_serve.add_argument("--host", default="127.0.0.1")
    p_serve.add_argument("--port", type=int, default=8000)
    p_serve.add_argument("--quiet", action="store_true", help="log errors only, not every request")
    return parser


def main(argv: list[str] | None = None, layout: Layout | None = None) -> int:
    args = build_parser().parse_args(argv)
    layout = layout or Layout(ROOT)
    try:
        if args.command == "new":
            dest = create_site(
                layout, args.slug, title=args.title, description=args.description,
                tags=parse_tags(args.tags), status=args.status, template=args.template,
            )
            print(f"created {rel(layout, dest)}/")
            status = build_manifest(layout)
            print(f"next: edit {rel(layout, dest)}/index.html, then run: make serve")
            return status
        if args.command == "list":
            return cmd_list(layout)
        if args.command == "build":
            return build_manifest(layout)
        if args.command == "check":
            return run_check(layout, args.slugs, args.strict)
        if args.command == "serve":
            if not 0 <= args.port <= 65535:
                raise UsageError("--port must be between 0 and 65535")
            return serve(layout, args.host, args.port, args.quiet)
    except UsageError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    return 2


if __name__ == "__main__":
    sys.exit(main())
