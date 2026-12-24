"""Collects the options and commands that the manual pages of three systemd versions describe (tests/help.json).

usage: python3 -I make-help.py <out.json> <version>=<systemd source folder> ...
"""
import json
import os
import re
import sys

TOOLS = {"systemctl": "systemctl.xml", "journalctl": "journalctl.xml", "systemd-analyze": "systemd-analyze.xml", "systemd-run": "systemd-run.xml", "systemd-cgtop": "systemd-cgtop.xml", "systemd-delta": "systemd-delta.xml"}

out = {}
for item in sys.argv[2:]:
    version, folder = item.split("=", 1)
    for tool, page in TOOLS.items():
        with open(os.path.join(folder, "man", page), encoding="utf-8") as stream:
            text = stream.read()
        with open(os.path.join(folder, "man", "standard-options.xml"), encoding="utf-8") as stream:
            text += stream.read()
        options = set(re.findall(r"<option>(--?[a-z0-9][a-z0-9-]*)", text))
        verbs = set(re.findall(r"<term>\s*<command>(?:systemd-analyze )?([a-z][a-z-]+)", text)) | set(re.findall(r"<title><command>systemd-analyze ([a-z][a-z-]+)", text))
        out.setdefault(tool, {})[version] = {"options": sorted(options), "verbs": sorted(verbs)}
with open(sys.argv[1], "w", encoding="utf-8") as stream:
    json.dump(out, stream, separators=(",", ":"))
    stream.write("\n")
