#!/usr/bin/env python3
"""Capture GIF animations from the photon-geodesics page (photon/index.html).

Adapted from binary/capture_gifs.py (same headless-Edge stills pipeline):

  1. Serve website/ over http (reuse a server already responding on the
     requested port, else start `python -m http.server` there; fall back
     8123 -> 8125). Never kill a server we did not start.
  2. For each timeline value t, render ONE deterministic still frame with
     Edge headless (--use-angle=swiftshader) at ?t=<t>&still=1, per the
     page contract (photon-viz.js stillMode renders a single frame, no rAF
     loop; every visual state is a pure function of t and the base spin).
  3. Crop/resize/quantize with Pillow and assemble segment GIFs (<8 MiB
     each; assembly automatically retries at narrower widths if a segment
     exceeds the cap):
        photon_critical_rays.gif   t in [0.05, 0.70], 120 ms/frame
                                     (ray family launches, near-critical
                                      winding resolves, full family held)
        photon_orbit_spin.gif      t in [0.60, 0.99], 150 ms/frame
                                     (orbiting photon at full-family hold,
                                      then the t>=0.70 spin sweep:
                                      a_base->0->0.9->a_base; with the
                                      default a_base=0.692085 the sweep is
                                      0.692->0->0.9->0.692)
        photon_full_sequence.gif   t in [0.00, 0.99], 140 ms/frame
                                     (whole 24 s loop compressed)
     GIFs are written to website/assets/ only (unlike the binary script,
     no copy is made to ../visuals/). Raw frames + QA extracts go to
     website/photon/qa-capture/.

Frame set captured (union, sorted): t = 0.00..0.99 step 0.01 (100 frames).
The full 24 s loop at 1x is compressed by the per-segment frame durations
above (effective 6.7-8.3 fps); the <8 MiB cap takes precedence, hence the
narrower width for the 100-frame full sequence.

Unlike binary/), photon_orbit_spin covers t in [0.60, 0.99] rather than
the whole timeline: the segment's purpose is the orbiting photon plus
the spin sweep, which is exactly the t>=0.60 portion (full family held
from ~0.67, sweep from 0.70). The whole-timeline story is the separate
photon_full_sequence segment, so the two files do not duplicate each
other.

Crop box: the canvas is position:absolute; inset:0 (photon/index.html),
so at --window-size=1180,760 the canvas fills the wrap and the page
overlays (title panel, phase caption, transport/readout bar) together
with the canvas make up the full screenshot. The full frame is retained
deliberately (as in binary/): the on-screen spin/radii readout and phase
caption make each GIF segment self-verifying, and no rectangular crop
can exclude the panels without amputating rays/labels.

Edge invocation: the prescribed command, plus --no-first-run,
--disable-sync and a per-worker --user-data-dir (under the system temp
dir). Each worker profile is warmed with one discarded throwaway capture
before real frames (fresh profiles render layout slightly differently).

Usage:
  C:\\Python314\\python.exe capture_gifs.py [--workers 3] [--width 640]
      [--colors 256] [--port 8123] [--skip-capture]
      [--test-ts 0.15,0.5,0.85]
"""

import argparse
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

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))          # website/photon
WEBSITE_DIR = os.path.dirname(SCRIPT_DIR)                        # website
ASSETS_DIR = os.path.join(WEBSITE_DIR, "assets")                 # website/assets
QA_DIR = os.path.join(SCRIPT_DIR, "qa-capture")
RAW_DIR = os.path.join(QA_DIR, "frames_raw")

WINDOW_SIZE = "1180,760"
CROP_BOX = (0, 0, 1180, 760)   # canvas fills the viewport wrap (inset:0)
VIRTUAL_TIME_BUDGET = "12000"
SHOT_TIMEOUT_SEC = 120

# ---- frame set ------------------------------------------------------------
ALL_TS = [round(0.01 * i, 3) for i in range(100)]                  # 0.00..0.99

# ---- segments: (filename, t_min, t_max, duration_ms_per_frame, width_px) --
SEGMENTS = [
    ("photon_critical_rays.gif",  0.05, 0.70, 120, 640),  # 66 fr, ~7.9 s
    ("photon_orbit_spin.gif",     0.60, 0.99, 150, 640),  # 40 fr, ~6.0 s
    ("photon_full_sequence.gif",  0.00, 0.99, 140, 560),  # 100 fr, ~14.0 s
]
MAX_BYTES = 8 * 1024 * 1024
WIDTH_FALLBACKS = [560, 500, 450]


def raw_path(t):
    return os.path.join(RAW_DIR, "frame_t%.3f.png" % t)


def http_ok(port, timeout=3):
    try:
        with urllib.request.urlopen(
            "http://localhost:%d/photon/index.html" % port, timeout=timeout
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
    url = "http://localhost:%d/photon/index.html?t=%.3f&still=1" % (port, t)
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


def frame_ok(t):
    p = raw_path(t)
    return os.path.isfile(p) and os.path.getsize(p) > 10000


def run_edge(port, t, out_png, profile_dir):
    os.makedirs(profile_dir, exist_ok=True)
    start = time.time()
    try:
        subprocess.run(edge_cmd(port, t, out_png, profile_dir),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=SHOT_TIMEOUT_SEC, check=False)
    except Exception as exc:
        print("[capture] t=%.3f FAILED (%s)" % (t, exc))
        return False, time.time() - start
    return frame_ok(t), time.time() - start


def capture_batch(port, ts, profiles):
    """Capture ts in parallel batches; profiles[i] is used for slot i.
    Returns list of t values that failed (after one sequential retry)."""
    pending = [t for t in ts if not frame_ok(t)]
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
            procs.append(subprocess.Popen(
                edge_cmd(port, t, raw_path(t), profiles[slot]),
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        for p in procs:
            try:
                p.wait(timeout=SHOT_TIMEOUT_SEC)
            except subprocess.TimeoutExpired:
                p.kill()
        for t in batch:
            if frame_ok(t):
                done += 1
            else:
                failed.append(t)
        print("[capture] %d/%d done (batch %.1fs, failed so far: %s)"
              % (done, len(pending), time.time() - t0,
                 ["%.3f" % t for t in failed]))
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
    procs, outs = [], []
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
                    help="disable Floyd-Steinberg dithering when quantizing")
    ap.add_argument("--skip-capture", action="store_true",
                    help="assemble from existing raw frames only")
    ap.add_argument("--test-ts", default=None,
                    help="comma list of t values to capture only (no assembly)")
    args = ap.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(ASSETS_DIR, exist_ok=True)

    ts = ([float(x) for x in args.test_ts.split(",") if x.strip()]
          if args.test_ts else ALL_TS)

    port, server_proc = find_or_start_server(args.port)
    print("[plan] port=%d workers=%d width=%s colors=%d frames=%d"
          % (port, args.workers, args.width or "per-segment",
             args.colors, len(ts)))
    try:
        if not args.skip_capture:
            tmp_root = tempfile.mkdtemp(prefix="edge-photon-capture-")
            profiles = [os.path.join(tmp_root, "profile_w%d" % i)
                        for i in range(max(1, args.workers))]
            try:
                warm_profiles(port, profiles)
                failed = capture_batch(port, ts, profiles)
            finally:
                shutil.rmtree(tmp_root, ignore_errors=True)
            if failed:
                print("[capture] FAILED frames: %s"
                      % ["%.3f" % t for t in failed])
                missing = [t for t in ts if not frame_ok(t)]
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
            widths_try = [width] if args.width else \
                [width] + [w for w in WIDTH_FALLBACKS if w < width]
            out = None
            for w in widths_try:
                out = build_gif(name, seg_ts, dur_ms, w, args.colors,
                                dither=not args.no_dither)
                size = os.path.getsize(out)
                print("[gif] %-28s width=%d frames=%3d size=%.2f MB %s"
                      % (name, w, len(seg_ts), size / 1e6,
                         "OVER-8MB, retrying narrower" if size > MAX_BYTES else "ok"))
                if size <= MAX_BYTES:
                    width = w
                    break
            info = extract_qa(out, name.replace(".gif", ""))
            info["t_range"] = (t0, t1)
            info["dur_ms"] = dur_ms
            info["width"] = width
            results.append(info)
            print("[gif] %-28s frames=%3d duration=%5.2fs size=%.2f MB %s"
                  % (name, info["n_frames"], info["duration_s"],
                     info["bytes"] / 1e6,
                     "OVER-8MB!" if info["bytes"] > MAX_BYTES else "ok"))
        print("[done] GIFs in %s" % ASSETS_DIR)
        for r in results:
            print("  %s t=%s frames=%d dur=%.2fs bytes=%d width=%d qa=%s"
                  % (os.path.basename(r["path"]), r["t_range"],
                     r["n_frames"], r["duration_s"], r["bytes"], r["width"],
                     [os.path.basename(p) for p in r["qa"]]))
        return 0
    finally:
        if server_proc is not None:
            server_proc.terminate()
            print("[server] stopped http.server we started")


if __name__ == "__main__":
    sys.exit(main())
