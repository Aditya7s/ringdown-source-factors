#!/usr/bin/env python
"""Website asset/contract checker (independent of subagent internals).

Verifies: contract DOM ids present in index.html; local src/href targets
exist; JSON files parse; media.json asset paths exist; JS files pass
node --check (if node available). Exit 1 on any failure.
Run: python tests/check_assets.py   (from anywhere)
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent
fails = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


html = (SITE / "index.html").read_text(encoding="utf-8")
REQUIRED_IDS = [
    "bh-canvas", "bh-spin", "bh-tilt", "bh-speed", "bh-pause",
    "overtone-canvas", "ov-n", "ov-n-val", "ov-t0", "ov-t0-val", "ov-stats",
    "mismatch-canvas", "qnm-canvas", "qnm-spin", "qnm-spin-val",
    "factor-bars", "gallery-grid", "papers-grid",
]
for rid in REQUIRED_IDS:
    check(f"id #{rid} present", f'id="{rid}"' in html)

# local references exist (skip http/mailto/# and ../references links which
# point outside website/ but inside project — still checked relative to SITE)
refs = re.findall(r'(?:src|href)="([^"]+)"', html)
missing = []
for ref in refs:
    if ref.startswith(("http://", "https://", "mailto:", "#", "data:")):
        continue
    path_part = ref.split("#")[0].split("?")[0]
    target = (SITE / path_part).resolve()
    if path_part and not target.exists():
        missing.append(ref)
check("all local src/href targets exist", not missing, f"missing={missing}")

for jf in ["waveform", "coeffs", "mismatch", "qnm_spectrum", "factorization",
           "media", "papers"]:
    p = SITE / "data" / f"{jf}.json"
    ok = p.exists()
    detail = ""
    if ok:
        try:
            json.loads(p.read_text(encoding="utf-8"))
        except Exception as e:
            ok, detail = False, str(e)
    check(f"data/{jf}.json exists+parses", ok, detail)

media_p = SITE / "data" / "media.json"
if media_p.exists():
    media = json.loads(media_p.read_text(encoding="utf-8"))
    miss = [m["src"] for m in media if not (SITE / m["src"]).exists()]
    check("media.json assets exist", not miss and len(media) >= 6,
          f"n={len(media)} missing={miss}")

node = shutil.which("node")
if node:
    for js in ["hero/blackhole.js", "js/core.js", "js/charts.js", "js/gallery.js"]:
        p = SITE / js
        r = subprocess.run([node, "--check", str(p)], capture_output=True, text=True) \
            if p.exists() else None
        check(f"node --check {js}", bool(r and r.returncode == 0),
              (r.stderr.strip()[:200] if r else "missing"))
else:
    print("SKIP node --check (node not on PATH)")

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
