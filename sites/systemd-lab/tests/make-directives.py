#!/usr/bin/env python3
"""Write ../directives.js: every setting systemd knows in the sections this page reads.

usage: make-directives.py <version>=<systemd source tree> ...   (oldest first; needs jinja2)

The names and the reader of each value come from src/core/load-fragment-gperf.gperf.in, the man page and the
version a setting was added in from man/*.xml. Paths are only read, never written to the file.
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

import jinja2

SECTIONS = ["Unit", "Install", "Service", "Socket", "Timer", "Path"]
REMOVED = {"DISABLED_LEGACY": "removed", "DISABLED_CONFIGURATION": "off", "DISABLED_EXPERIMENTAL": "off"}


def load(root):
    source = open(os.path.join(root, "src/core/load-fragment-gperf.gperf.in"), encoding="utf-8").read()
    flags = {key: 1 for key in re.findall(r"\b(?:HAVE|ENABLE)_\w+", source)}
    text = jinja2.Environment(trim_blocks=True).from_string(source).render(**flags).split("%%", 1)[1]
    out = {}
    for line in text.splitlines():
        line = line.strip()
        match = re.match(r"^([A-Z]\w*)\.(\w+),\s*(\w+)\s*,\s*([^,]+),", line)
        if match:
            section, key, reader, extra = match.groups()
            kind = REMOVED[extra.strip()] if reader == "config_parse_warn_compat" else reader.replace("config_parse_", "")
            if reader == "NULL":
                kind = "install"
            if extra.strip() == "true":
                kind += "!"
            if section in SECTIONS:
                out[(section, key)] = kind
        elif line and not line.startswith(("%", "{", "#")):
            raise SystemExit(f"not understood: {line}")
    return out


PAGES = {
    "Unit": ["systemd.unit"], "Install": ["systemd.unit"], "Timer": ["systemd.timer"], "Path": ["systemd.path"],
    "Service": ["systemd.service", "systemd.exec", "systemd.resource-control", "systemd.kill"],
    "Socket": ["systemd.socket", "systemd.exec", "systemd.resource-control", "systemd.kill"],
}


def manual(root):
    """{(page, key): version added}"""
    out = {}
    for page in sorted({page for pages in PAGES.values() for page in pages}):
        text = open(os.path.join(root, "man", page + ".xml"), encoding="utf-8").read()
        text = re.sub(r"<!DOCTYPE[^>]*\[.*?\]>|<!DOCTYPE[^>]*>", "", text, flags=re.S)
        text = re.sub(r"&(?!amp;|lt;|gt;|quot;|apos;|#)\w+;", "", text)
        for entry in ET.fromstring(text).iter("varlistentry"):
            since = None
            for node in entry.iter("{http://www.w3.org/2001/XInclude}include"):
                if node.get("href") == "version-info.xml":
                    since = node.get("xpointer").lstrip("v")
            for term in entry.findall("term"):
                for name in term.iter("varname"):
                    found = re.match(r"\s*([A-Z]\w*)=", name.text or "")  # also DevicePolicy=auto|closed|strict
                    if found:
                        out.setdefault((page, found[1]), since)
    return out


def main():
    trees = [item.split("=", 1) for item in sys.argv[1:]]
    tables = [load(root) for _, root in trees]
    pages = {}
    for _, root in trees:
        pages.update(manual(root))
    kinds = sorted({kind for table in tables for kind in table.values()})
    lines = {section: [] for section in SECTIONS}
    for section, key in sorted({item for table in tables for item in table}):
        masks = {}
        for bit, table in enumerate(tables):
            if (section, key) in table:
                masks[table[(section, key)]] = masks.get(table[(section, key)], 0) | 1 << bit
        page = next((page for page in PAGES[section] if (page, key) in pages), None)
        since = pages[(page, key)] if page else None
        note = PAGES[section].index(page) if page else ""
        lines[section].append(f"{key}:" + "+".join(f"{kinds.index(kind)}.{mask}" for kind, mask in masks.items()) + f":{note}:{since or ''}")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "directives.js")
    with open(path, "w", encoding="utf-8") as stream:
        stream.write("// Made by tests/make-directives.py from systemd's own source. Do not edit.\n")
        stream.write("// name : reader.versions(+reader.versions) : man page : version it was added in\n")
        stream.write("// versions: " + ", ".join(f"{1 << i} = {name}" for i, (name, _) in enumerate(trees)) + "\n")
        stream.write("export const KINDS = '" + " ".join(kinds) + "'.split(' ');\n")
        stream.write("export const PAGES = {\n" + "".join(f"  {name}: {PAGES[name]!r},\n" for name in SECTIONS) + "};\n")
        stream.write("export const TABLE = {\n")
        for section in SECTIONS:
            stream.write(f"  {section}: [\n")
            line = ""
            for item in lines[section]:
                if len(line) + len(item) > 116:
                    stream.write(f"    '{line.strip()}',\n")
                    line = ""
                line += item + " "
            stream.write(f"    '{line.strip()}',\n  ].join(' '),\n")
        stream.write("};\n")
    print({name: len(items) for name, items in lines.items()}, os.path.getsize(path), "bytes")


main()
