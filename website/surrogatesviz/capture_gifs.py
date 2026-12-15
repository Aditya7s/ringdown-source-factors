#!/usr/bin/env python3
"""Capture GIF animations from the surrogate-surface page (surrogatesviz/index.html).

Adapted from ../binary/capture_gifs.py and ../ringdownviz/capture_gifs.py
(same pipeline, same contract):
  1. Serve website/ over http (reuse a server already responding on the
     requested port, else start `python -m http.server` there;
     fall back 8123 -> 8125).
  2. For each t, render ONE deterministic still frame with Edge headless
     (--use-angle=swiftshader) at ?t=<t>&still=1 (surrogatesviz.js:
     stillMode renders a single frame, no rAF loop; every drawn quantity
     — camera azimuth/elevation/distance/target, marker pulse — is
     computeState(t), a pure function).
  3. Crop/resize/quantize with Pillow and assemble:
        surrogatesviz_orbit.gif         t in [0.02, 0.60]  (wide orbit; the
                                        zoom only starts at 0.55)
        surrogatesviz_marker.gif        t in [0.55, 0.98]  (zoom onto the
                                        BBH:0305 marker + pulse)
        surrogatesviz_full_sequence.gif t in [0.02, 0.98]  (whole timeline)
     GIFs (<8 MB each, auto-shrinking width if needed) go to
     website/assets/; posters (1000 px) to website/assets/posters/.
     Raw frames + QA extracts go to website/surrogatesviz/qa-capture/.

Frame sets:
  orbit:  t = 0.02..0.60 step 0.01          (59 frames, 110 ms each)
  marker: t = 0.55..0.98 step 0.01          (44 frames, 130 ms each)
  full:   t = 0.02..0.98 step 0.015         (65 frames, 140 ms each)
Poster ts (added to the union): orbit 0.30, marker 0.85, full 0.50.
QA stills t=0.20/0.50/0.85 are in the union via the segments/posters.

Crop box: the full 1180x760 screenshot. The WebGL canvas fills
.canvas-wrap and the transport/stage stack below it is retained
deliberately (as in the binary/ringdownviz captures): no rectangular
crop can exclude the chrome without cutting the surface, and the
retained stage pill + readout make each GIF's segment self-verifying.
The projected axis-tick/marker labels live inside the canvas-wrap, so
they survive in every frame.

Edge invocation mirrors the sibling scripts: --no-first-run,
--disable-sync, per-worker --user-data-dir under the system temp dir,
each profile warmed with one discarded capture (first-run profiles lay
out slightly differently; mixing them would make panels jump).

Usage:
  python capture_gifs.py [--workers 3] [--width 800] [--colors 256]
      [--port 8123] [--skip-capture] [--test-ts 0.2,0.5,0.85]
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
PYTHON = sys.executable or r"C:\Python314\python.exe"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))           # website/surrogatesviz
WEBSITE_DIR = os.path.dirname(SCRIPT_DIR)                         # website
ASSETS_DIR = os.path.join(WEBSITE_DIR, "assets")                  # website/assets
POSTERS_DIR = os.path.join(ASSETS_DIR, "posters")
QA_DIR = os.path.join(SCRIPT_DIR, "qa-capture")
RAW_DIR = os.path.join(QA_DIR, "frames_raw")

WINDOW_SIZE = "1180,760"
CROP_BOX = (0, 0, 1180, 760)   # full screenshot (chrome retained, see docstring)
VIRTUAL_TIME_BUDGET = "12000"
SHOT_TIMEOUT_SEC = 120
MAX_BYTES = 8 * 1024 * 1024


def t_range(t0, t1, step):
    out, t = [], t0
    while t <= t1 + 1e-9:
        out.append(round(t, 3))
        t += step
    return out


# ---- segments: (filename, ts, duration_ms_per_frame, width_px, poster_t) --
SEGMENTS = [
    ("surrogatesviz_orbit.gif", t_range(0.02, 0.60, 0.01), 110, 800, 0.30),
    ("surrogatesviz_marker.gif", t_range(0.55, 0.98, 0.01), 130, 800, 0.85),
    ("surrogatesviz_full_sequence.gif", t_range(0.02, 0.98, 0.015), 140, 640, 0.50),
]
POSTER_WIDTH = 1000

# union of t jobs, poster ts included
JOBS = sorted({t for _, ts, _, _, pt in SEGMENTS for t in list(ts) + [pt]})


def raw_path(t):
    return os.path.join(RAW_DIR, "t%.3f.png" % t)


def http_ok(port, timeout=3):
    try:
        with urllib.request.urlopen(
            "http://localhost:%d/surrogatesviz/index.html" % port, timeout=timeout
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
    url = "http://localhost:%d/surrogatesviz/index.html?t=%.3f&still=1" % (port, t)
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
    os.makedirs(profile_dir, exist_ok=True)
    start = time.time()
    try:
        subprocess.run(edge_cmd(port, t, out_png, profile_dir),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=SHOT_TIMEOUT_SEC, check=False)
    except Exception as exc:
        print("[capture] t=%.3f FAILED (%s)" % (t, exc))
        return False, time.time() - start
    ok = os.path.isfile(out_png) and os.path.getsize(out_png) > 10000
    return ok, time.time() - start


def frame_ok(t):
    p = raw_path(t)
    return os.path.isfile(p) and os.path.getsize(p) > 10000


def capture_batch(port, ts, profiles):
    """Capture ts in parallel batches. Returns failed ts (after one retry)."""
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
    procs, outs = [], []
    for slot, prof in enumerate(profiles):
        out = os.path.join(QA_DIR, "warmup_w%d.png" % slot)
        outs.append(out)
        procs.append(subprocess.Popen(
            edge_cmd(port, 0.30, out, prof),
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


def build_gif_under_cap(name, ts, duration_ms, width, colors, dither=True):
    """Build at width; shrink by 80px steps while over the 8 MB cap."""
    w = width
    while True:
        out = build_gif(name, ts, duration_ms, w, colors, dither)
        size = os.path.getsize(out)
        if size <= MAX_BYTES or w <= 400:
            if size > MAX_BYTES:
                print("[gif] WARNING %s still over cap at width %d" % (name, w))
            return out, w
        print("[gif] %s %.2f MB at width %d over cap; shrinking" % (name, size / 1e6, w))
        w -= 80


def build_poster(gif_name, t):
    stem = gif_name[:-4]  # strip .gif
    out = os.path.join(POSTERS_DIR, stem + ".png")
    img = load_frame(t, POSTER_WIDTH)
    img.save(out, optimize=True)
    return out


def extract_qa(gif_path, label):
    """Save first/middle/last frames of a GIF as QA PNGs; return info dict."""
    im = Image.open(gif_path)
    n = getattr(im, "n_frames", 1)
    for idx in sorted({0, n // 2, max(0, n - 1)}):
        im.seek(idx)
        im.convert("RGB").save(os.path.join(QA_DIR, "qa_%s_f%02d.png" % (label, idx)))
    total_ms = 0
    for i in range(n):
        im.seek(i)
        total_ms += im.info.get("duration", 0) or 0
    return {"path": gif_path, "n_frames": n, "duration_s": total_ms / 1000.0,
            "bytes": os.path.getsize(gif_path)}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=8123)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--width", type=int, default=None,
                    help="override per-segment widths (default: SEGMENTS widths)")
    ap.add_argument("--colors", type=int, default=256)
    ap.add_argument("--no-dither", action="store_true")
    ap.add_argument("--skip-capture", action="store_true",
                    help="assemble from existing raw frames only")
    ap.add_argument("--test-ts", default=None,
                    help="comma list of t values to capture only (no assembly)")
    args = ap.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(ASSETS_DIR, exist_ok=True)
    os.makedirs(POSTERS_DIR, exist_ok=True)

    if args.test_ts:
        ts = [float(x) for x in args.test_ts.split(",") if x.strip()]
    else:
        ts = JOBS

    port, server_proc = find_or_start_server(args.port)
    print("[plan] port=%d workers=%d width=%s colors=%d frames=%d"
          % (port, args.workers, args.width or "per-segment", args.colors, len(ts)))
    try:
        if not args.skip_capture:
            tmp_root = tempfile.mkdtemp(prefix="edge-surrogatesviz-capture-")
            profiles = [os.path.join(tmp_root, "profile_w%d" % i)
                        for i in range(max(1, args.workers))]
            try:
                warm_profiles(port, profiles)
                failed = capture_batch(port, ts, profiles)
            finally:
                shutil.rmtree(tmp_root, ignore_errors=True)
            if failed:
                print("[capture] FAILED frames: %s" % ["%.3f" % t for t in failed])
                missing = [t for t in ts if not frame_ok(t)]
                if missing:
                    print("[abort] %d frames missing; not assembling" % len(missing))
                    return 1
        if args.test_ts:
            print("[test] captured: %s" % ["%.3f" % t for t in ts])
            return 0

        print("[assemble] crop=%s width=%s" % (CROP_BOX, args.width or "per-segment"))
        results = []
        for name, seg_ts, dur_ms, seg_width, poster_t in SEGMENTS:
            width = args.width or seg_width
            out, used_w = build_gif_under_cap(name, seg_ts, dur_ms, width,
                                              args.colors, dither=not args.no_dither)
            poster = build_poster(name, poster_t)
            info = extract_qa(out, name[:-4])
            info.update({"t_range": (seg_ts[0], seg_ts[-1]), "dur_ms": dur_ms,
                         "width": used_w, "poster": poster, "poster_t": poster_t})
            results.append(info)
            print("[gif] %-32s frames=%3d duration=%5.2fs width=%d size=%.2f MB %s"
                  % (name, info["n_frames"], info["duration_s"], used_w,
                     info["bytes"] / 1e6,
                     "OVER-8MB!" if info["bytes"] > MAX_BYTES else "ok"))
            print("      poster=%s (t=%.2f, %d bytes)"
                  % (os.path.basename(poster), poster_t, os.path.getsize(poster)))
        print("[done] GIFs in %s ; posters in %s" % (ASSETS_DIR, POSTERS_DIR))
        for r in results:
            print("  %s t=%s frames=%d dur=%.2fs bytes=%d wide=%d poster_t=%.2f"
                  % (os.path.basename(r["path"]), r["t_range"], r["n_frames"],
                     r["duration_s"], r["bytes"], r["width"], r["poster_t"]))
        return 0
    finally:
        if server_proc is not None:
            server_proc.terminate()
            print("[server] stopped http.server we started")


if __name__ == "__main__":
    sys.exit(main())
