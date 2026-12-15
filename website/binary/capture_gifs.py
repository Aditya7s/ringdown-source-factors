#!/usr/bin/env python3
"""Capture GIF animations from the binary-merger WebGL page (binary/index.html).

Pipeline (reproducible):
  1. Serve website/ over http (reuse a server already responding on the
     requested port, else start `python -m http.server` there; fall back
     8123 -> 8125).
  2. For each timeline value t, render ONE deterministic still frame with
     Edge headless (--use-angle=swiftshader) at ?t=<t>&still=1, per the
     page contract (binary-shader.js: stillMode renders a single frame,
     no rAF loop; all uniforms are a pure function of t).
  3. Crop/resize/quantize with Pillow and assemble segment GIFs:
       binary_inspiral.gif        t in [0.02, 0.615] (orbit + inspiral;
                                      0.62 itself already reads "Merger")
       binary_merger.gif          t in [0.60, 0.72]  (coalescence 0.66 +- 0.06)
       binary_ringdown.gif        t in [0.70, 0.98]  (post-merger caption range)
       binary_full_sequence.gif   t in [0.02, 0.98]  (whole timeline)
     Copies are written to website/assets/ and visuals/ (same filenames).
     Raw frames + QA extracts go to website/binary/qa-capture-v2/.
     (v2 = no-disk recapture after the shader removed accretion disks;
     the v1 qa-capture/ frames are stale disk-version frames and must
     not be reused -- capture_batch() skips frames already on disk.)

Stage boundaries are taken from the page itself (binary-shader.js STAGES,
verified 2026-12-14): Orbit 0.00-0.30, Inspiral 0.30-0.62, Merger
0.62-0.70, Ringdown 0.70-1.00. Internal physics constants in the shader:
coalescence flash at t=0.66, centres fully merged by t=0.68, ringdown
oscillation from t=0.68 (caption still reads "Merger" until 0.70).

Frame set actually captured (union, sorted):
  * t = 0.02..0.98 step 0.01  (97 frames; includes the prescribed
    step-0.02 coarse timeline as its even-hundredths subset)
  * plus half-steps 0.505,0.515,...,0.715 (22 frames) densifying the
    late-inspiral / merger approach where the orbital phase advances
    fastest and the coalescence flash (width ~0.012 in t) must be sampled.
  Total 119 unique frames.

Why not exactly step 0.02 / 80-100 ms? 49 coarse frames cannot reach the
target durations (>=16 s full sequence) at 80-100 ms (49*0.1s = 4.9 s),
and the merger segment would have only ~7 frames. Durations are therefore
met with denser sampling plus per-segment frame durations of
125-225 ms (effective 4-8 fps). The <8 MB cap per GIF takes precedence;
re-run assembly with --width/--colors if a GIF exceeds it.

Crop box: the canvas is `position:absolute; inset:0` (binary/index.html),
so at --window-size=1180,760 the canvas fills the whole screenshot and
CROP_BOX = (0, 0, 1180, 760) is the full frame. The page overlays (title,
stage caption panel, transport bar) are retained deliberately: no
rectangular crop can exclude them without amputating the remnant photon
ring / GW ripples at merger/ringdown (the remnant spans most of the frame), and the
retained stage caption + t/separation readout make each GIF's stage range
self-verifying. Canvas region == screenshot region here.

Edge invocation: the prescribed command, plus --no-first-run,
--disable-sync and a per-worker --user-data-dir (under the system temp
dir). Profile isolation is required for parallel workers and avoids
contention with any interactive Edge profile; --disable-sync avoids a
multi-second post-screenshot sync teardown delay observed in testing
(~7.3 s -> ~5-6 s per frame). Each worker profile is warmed with one
discarded throwaway capture before real frames, because a first-run
profile renders the DOM/CSS layout slightly differently (stage panel
position) than a settled profile -- mixing them would make the panel
jump between GIF frames.

Usage:
  C:\\Python314\\python.exe capture_gifs.py [--workers 3] [--width 1000]
      [--colors 256] [--port 8123] [--skip-capture]
      [--test-ts 0.15,0.66,0.85]
"""

import argparse
import concurrent.futures
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

from PIL import Image

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
PYTHON = r"C:\Python314\python.exe"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))          # website/binary
WEBSITE_DIR = os.path.dirname(SCRIPT_DIR)                        # website
ASSETS_DIR = os.path.join(WEBSITE_DIR, "assets")                 # website/assets
VISUALS_DIR = os.path.join(WEBSITE_DIR, "..", "visuals")         # visuals
QA_DIR = os.path.join(SCRIPT_DIR, "qa-capture-v2")
RAW_DIR = os.path.join(QA_DIR, "frames_raw")

WINDOW_SIZE = "1180,760"
CROP_BOX = (0, 0, 1180, 760)   # canvas fills the viewport (inset:0)
VIRTUAL_TIME_BUDGET = "12000"
SHOT_TIMEOUT_SEC = 120

# ---- frame set ------------------------------------------------------------
BASE_TS = [round(0.02 + 0.01 * i, 3) for i in range(97)]          # 0.02..0.98
EXTRA_TS = [round(0.505 + 0.01 * i, 3) for i in range(22)]        # 0.505..0.715
ALL_TS = sorted(set(BASE_TS) | set(EXTRA_TS))                     # 119 frames

# ---- segments: (filename, t_min, t_max, duration_ms_per_frame, width_px) --
# Widths start at the prescribed 1000 px and are reduced only where the
# <8 MB cap requires it (measured at 1000 px/256c/dither: inspiral
# 10.0 MB, full 17.6 MB; merger 4.4 MB and ringdown 4.8 MB already fit).
# 128-colour / no-dither variants were tested and rejected (visible
# banding in the starfield/sky gradients for <15% size saving).
SEGMENTS = [
    ("binary_inspiral.gif",       0.02, 0.615, 125, 800),  # 72 fr, ~8.6 s stored
    ("binary_merger.gif",         0.60, 0.72, 140, 1000),  # 25 fr, ~3.5 s
    ("binary_ringdown.gif",       0.70, 0.98, 225, 1000),  # 31 fr, ~6.8 s
    ("binary_full_sequence.gif",  0.02, 0.98, 145, 540),   # 119 fr, ~16.7 s; 560px v2 attempt was 8,245,339 B (>8,000,000 B cap)
]
MAX_BYTES = 8 * 1024 * 1024


def raw_path(t):
    return os.path.join(RAW_DIR, "frame_t%.3f.png" % t)


def http_ok(port, timeout=3):
    try:
        with urllib.request.urlopen(
            "http://localhost:%d/binary/index.html" % port, timeout=timeout
        ) as r:
            return r.status == 200
    except Exception:
        return False


def find_or_start_server(preferred):
    """Reuse a responding server, else start one. Returns (port, proc|None)."""
    candidates = [preferred] + [p for p in (8123, 8125) if p != preferred]
    for port in candidates:
        if http_ok(port):
            print("[server] reusing existing server on port %d" % port)
            return port, None
    for port in candidates:
        proc = subprocess.Popen(
            [PYTHON, "-m", "http.server", str(port), "--directory", WEBSITE_DIR],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        for _ in range(20):
            time.sleep(0.5)
            if http_ok(port):
                print("[server] started http.server on port %d (pid %d)"
                      % (port, proc.pid))
                return port, proc
        proc.terminate()
    raise RuntimeError("could not reach or start an HTTP server on %s" % candidates)


def edge_cmd(port, t, out_png, profile_dir):
    url = "http://localhost:%d/binary/index.html?t=%.3f&still=1" % (port, t)
    return [
        EDGE,
        "--headless=new",
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-sync",
        "--user-data-dir=" + profile_dir,
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--window-size=" + WINDOW_SIZE,
        "--virtual-time-budget=" + VIRTUAL_TIME_BUDGET,
        "--screenshot=" + out_png,
        url,
    ]


def run_edge(port, t, out_png, profile_dir):
    """Run one Edge screenshot; return (ok, elapsed_sec)."""
    os.makedirs(profile_dir, exist_ok=True)
    start = time.time()
    try:
        subprocess.run(edge_cmd(port, t, out_png, profile_dir),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=SHOT_TIMEOUT_SEC, check=False)
    except Exception as exc:  # timeout etc.
        print("[capture] t=%.3f FAILED (%s)" % (t, exc))
        return False, time.time() - start
    ok = os.path.isfile(out_png) and os.path.getsize(out_png) > 10000
    return ok, time.time() - start


def capture_batch(port, ts, profiles):
    """Capture ts in parallel batches; profiles[i] is used for slot i.

    Returns list of t values that failed (after one sequential retry).
    """
    pending = [t for t in ts
               if not (os.path.isfile(raw_path(t))
                       and os.path.getsize(raw_path(t)) > 10000)]
    if not pending:
        print("[capture] all %d frames already present, skipping" % len(ts))
        return []
    print("[capture] need %d frames, workers=%d" % (len(pending), len(profiles)))
    width = len(profiles)
    done, failed = 0, []
    for base in range(0, len(pending), width):
        batch = pending[base:base + width]
        t0 = time.time()
        procs = []
        for slot, t in enumerate(batch):
            out = raw_path(t)
            procs.append(subprocess.Popen(
                edge_cmd(port, t, out, profiles[slot]),
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        for p in procs:
            try:
                p.wait(timeout=SHOT_TIMEOUT_SEC)
            except subprocess.TimeoutExpired:
                p.kill()
        for t in batch:
            if os.path.isfile(raw_path(t)) and os.path.getsize(raw_path(t)) > 10000:
                done += 1
            else:
                failed.append(t)
        print("[capture] %d/%d done (batch %.1fs, failed so far: %s)"
              % (done, len(pending), time.time() - t0,
                 ["%.3f" % t for t in failed]))
    # sequential retry with the first (warm) profile
    still_failed = []
    for t in failed:
        ok, el = run_edge(port, t, raw_path(t), profiles[0])
        print("[capture] retry t=%.3f ok=%s (%.1fs)" % (t, ok, el))
        if not ok:
            still_failed.append(t)
    return still_failed


def warm_profiles(port, profiles):
    """One discarded capture per profile so first-run layout variance in a
    fresh Edge profile cannot leak into real frames."""
    procs = []
    outs = []
    for slot, prof in enumerate(profiles):
        out = os.path.join(QA_DIR, "warmup_w%d.png" % slot)
        outs.append(out)
        procs.append(subprocess.Popen(
            edge_cmd(port, 0.50, out, prof),
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    for p in procs:
        try:
            p.wait(timeout=SHOT_TIMEOUT_SEC)
        except subprocess.TimeoutExpired:
            p.kill()
    for out in outs:
        if os.path.isfile(out):
            os.remove(out)
    print("[capture] warmed %d worker profile(s)" % len(profiles))


def load_frame(t, width):
    img = Image.open(raw_path(t)).convert("RGB")
    img = img.crop(CROP_BOX)
    if img.size[0] != width:
        h = round(img.size[1] * width / img.size[0])
        img = img.resize((width, h), Image.LANCZOS)
    return img


_FRAME_CACHE = {}


def quantized_frame(t, width, colors, dither=True):
    key = (t, width, colors, dither)
    if key not in _FRAME_CACHE:
        im = load_frame(t, width)
        n = colors if colors else 256
        im = im.quantize(colors=n, method=Image.MEDIANCUT,
                         dither=Image.FLOYDSTEINBERG if dither else Image.NONE)
        _FRAME_CACHE[key] = im.copy()
    return _FRAME_CACHE[key].copy()


def build_gif(name, ts, duration_ms, width, colors, dither=True):
    frames = [quantized_frame(t, width, colors, dither) for t in ts]
    out = os.path.join(ASSETS_DIR, name)
    frames[0].save(out, save_all=True, append_images=frames[1:],
                   duration=duration_ms, loop=0, optimize=True)
    return out


def extract_qa(gif_path, label):
    """Save first/middle/last frames of a GIF as QA PNGs; return info dict."""
    im = Image.open(gif_path)
    n = getattr(im, "n_frames", 1)
    infos = []
    picks = sorted({0, n // 2, max(0, n - 1)})
    for idx in picks:
        im.seek(idx)
        p = os.path.join(QA_DIR, "qa_%s_f%02d.png" % (label, idx))
        im.convert("RGB").save(p)
        infos.append(p)
    total_ms = 0
    for i in range(n):
        im.seek(i)
        total_ms += im.info.get("duration", 0) or 0
    return {"path": gif_path, "n_frames": n, "duration_s": total_ms / 1000.0,
            "bytes": os.path.getsize(gif_path), "qa": infos}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=8123)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--width", type=int, default=None,
                    help="override per-segment widths (default: SEGMENTS widths)")
    ap.add_argument("--colors", type=int, default=256)
    ap.add_argument("--no-dither", action="store_true",
                    help="disable Floyd-Steinberg dithering when quantizing "
                         "(much smaller GIFs, possible banding in gradients)")
    ap.add_argument("--skip-capture", action="store_true",
                    help="assemble from existing raw frames only")
    ap.add_argument("--test-ts", default=None,
                    help="comma list of t values to capture only (no assembly)")
    args = ap.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(ASSETS_DIR, exist_ok=True)
    os.makedirs(VISUALS_DIR, exist_ok=True)

    if args.test_ts:
        ts = [float(x) for x in args.test_ts.split(",") if x.strip()]
    else:
        ts = ALL_TS

    port, server_proc = find_or_start_server(args.port)
    print("[plan] port=%d workers=%d width=%s colors=%d frames=%d"
          % (port, args.workers, args.width or "per-segment",
             args.colors, len(ts)))
    try:
        if not args.skip_capture:
            tmp_root = tempfile.mkdtemp(prefix="edge-binary-capture-")
            profiles = [os.path.join(tmp_root, "profile_w%d" % i)
                        for i in range(max(1, args.workers))]
            try:
                warm_profiles(port, profiles)
                failed = capture_batch(port, ts, profiles)
            finally:
                shutil.rmtree(tmp_root, ignore_errors=True)
            if failed:
                print("[capture] FAILED frames: %s" % ["%.3f" % t for t in failed])
                missing = [t for t in ts if not os.path.isfile(raw_path(t))]
                if missing:
                    print("[abort] %d frames missing; not assembling" % len(missing))
                    return 1
        if args.test_ts:
            print("[test] captured: %s" % ["%.3f" % t for t in ts])
            return 0

        print("[assemble] crop=%s width=%s" % (CROP_BOX, args.width or "per-segment"))
        results = []
        for name, t0, t1, dur_ms, seg_width in SEGMENTS:
            seg_ts = [t for t in ALL_TS if t0 - 1e-9 <= t <= t1 + 1e-9]
            width = args.width or seg_width
            out = build_gif(name, seg_ts, dur_ms, width, args.colors,
                            dither=not args.no_dither)
            copy_dst = os.path.join(VISUALS_DIR, name)
            shutil.copy2(out, copy_dst)
            info = extract_qa(out, name.replace(".gif", ""))
            info["t_range"] = (t0, t1)
            info["dur_ms"] = dur_ms
            info["visuals_copy"] = copy_dst
            results.append(info)
            print("[gif] %-28s frames=%3d duration=%5.2fs size=%.2f MB %s"
                  % (name, info["n_frames"], info["duration_s"],
                     info["bytes"] / 1e6,
                     "OVER-8MB!" if info["bytes"] > MAX_BYTES else "ok"))
        print("[done] GIFs in %s and %s" % (ASSETS_DIR, VISUALS_DIR))
        for r in results:
            print("  %s t=%s frames=%d dur=%.2fs bytes=%d qa=%s"
                  % (os.path.basename(r["path"]), r["t_range"],
                     r["n_frames"], r["duration_s"], r["bytes"],
                     [os.path.basename(p) for p in r["qa"]]))
        return 0
    finally:
        if server_proc is not None:
            server_proc.terminate()
            print("[server] stopped http.server we started")


if __name__ == "__main__":
    sys.exit(main())
