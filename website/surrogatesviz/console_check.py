#!/usr/bin/env python3
"""Console-error + determinism check for surrogatesviz stills.

Runs Edge headless (SwiftShader) twice at ?t=0.5&still=1 with separate
fresh profiles, captures stderr, prints any CONSOLE/Uncaught lines
(Edge-internal noise excluded), and compares the two screenshots'
pixel hashes (deterministic stills must match exactly).
"""
import hashlib
import os
import subprocess
import sys
import tempfile

from PIL import Image

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
URL = "http://localhost:8123/surrogatesviz/index.html?t=0.5&still=1"
QA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "qa-capture")
shots = []
for i in (1, 2):
    out = os.path.join(QA, "det%d.png" % i)
    prof = tempfile.mkdtemp(prefix="edge-surr-det%d-" % i)
    cmd = [EDGE, "--headless=new", "--hide-scrollbars", "--no-first-run",
           "--disable-sync", "--user-data-dir=" + prof,
           "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
           "--window-size=1180,760", "--virtual-time-budget=12000",
           "--enable-logging=stderr", "--screenshot=" + out, URL]
    r = subprocess.run(cmd, stdout=subprocess.DEVNULL,
                       stderr=subprocess.PIPE, text=True, timeout=300)
    hits = [ln for ln in (r.stderr or "").splitlines()
            if "CONSOLE" in ln or "Uncaught" in ln]
    print(f"run{i}: stderr_lines={len((r.stderr or '').splitlines())} "
          f"console_hits={hits}")
    shots.append(out)

hashes = []
for p in shots:
    h = hashlib.md5(Image.open(p).convert("RGB").tobytes()).hexdigest()
    hashes.append(h)
    print(f"{os.path.basename(p)} pixel_md5={h}")
print("deterministic:", hashes[0] == hashes[1])
sys.exit(0 if hashes[0] == hashes[1] else 1)
