#!/usr/bin/env python3
"""Capture GIF animations from the nonlinear-ringdown page (nonlinearviz/index.html).

Adapted from ../ringdownviz/capture_gifs.py (itself adapted from
../binary/capture_gifs.py); same pipeline, same contract:
  1. Serve website/ over http (reuse a server already responding on the
     requested port, else start `python -m http.server` there;
     fall back 8123 -> 8125).
  2. For each (mode, t), render ONE deterministic still frame with Edge
     headless (--use-angle=swiftshader) at ?t=<t>&still=1&mode=<mode>
     (nonlinearviz.js: stillMode renders a single frame, no rAF loop;
     every uniform is computeState(t, mode), a pure function).
  3. Crop/resize/quantize with Pillow and assemble:
        nonlinearviz_linear.gif        mode=linear, t in [0.02, 0.48]
                                       (linear (4,4,0) replay only)
        nonlinearviz_quadratic.gif     mode=quad,   t in [0.50, 0.98]
                                       (+ quadratic 220x220 replay)
        nonlinearviz_full_sequence.gif mode=auto,   t in [0.02, 0.98]
                                       auto = linear (t<0.5) -> +quad
                                       (t>=0.5); the model switch at t=0.5
                                       is on-page (stage pill + mode button).
     GIFs go to website/assets/ (<8 MB each). Posters (one representative
     still per GIF, 1000 px wide) go to website/assets/posters/
     nonlinearviz_*.png. Raw frames + QA extracts go to
     website/nonlinearviz/qa-capture/.

Frame sets: t = 0.02..0.98 step 0.01 (97 frames) for the full sequence;
the linear/quadratic segments are the matching subsets of that grid
(47 / 49 frames). Poster ts (already on that grid): linear 0.25,
quad 0.62, full-sequence (auto) 0.75.

Crop box: the canvas is position:absolute; inset:0 inside .canvas-wrap and
the transport/stage stack below it is retained deliberately (as in the
binary/ringdownviz captures): no rectangular crop can exclude the chrome
without amputating the remnant/ripples, and the retained stage pill +
readout + mode buttons make each GIF's segment/mode self-verifying.
CROP_BOX is the full 1180x760 screenshot.

Edge invocation mirrors the sibling scripts: --no-first-run,
--disable-sync, per-worker --user-data-dir under the system temp dir, each
profile warmed with one discarded capture (first-run profiles lay out
slightly differently; mixing them would make panels jump between frames).

If a GIF exceeds 8,000,000 bytes it is rebuilt at progressively smaller
widths (see WIDTH_LADDER) until it fits; the width actually used is printed.

Usage:
  C:\\Python314\\python.exe capture_gifs.py [--workers 3] [--width 760]
      [--colors 256] [--port 8123] [--skip-capture]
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

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))           # website/nonlinearviz
WEBSITE_DIR = os.path.dirname(SCRIPT_DIR)                         # website
ASSETS_DIR = os.path.join(WEBSITE_DIR, "assets")                  # website/assets
POSTERS_DIR = os.path.join(ASSETS_DIR, "posters")
QA_DIR = os.path.join(SCRIPT_DIR, "qa-capture")
RAW_DIR = os.path.join(QA_DIR, "frames_raw")

WINDOW_SIZE = "1180,760"
CROP_BOX = (0, 0, 1180, 760)   # full screenshot (chrome retained, see docstring)
VIRTUAL_TIME_BUDGET = "12000"
SHOT_TIMEOUT_SEC = 120
MAX_BYTES = 8_000_000


def t_range(t0, t1, step):
    out, t = [], t0
    while t <= t1 + 1e-9:
        out.append(round(t, 3))
        t += step
    return out


# ---- segments: (filename, mode, ts, duration_ms_per_frame, start_width, poster_t)
SEGMENTS = [
    ("nonlinearviz_linear.gif", "linear",
     t_range(0.02, 0.48, 0.01), 130, 760, 0.25),
    ("nonlinearviz_quadratic.gif", "quad",
     t_range(0.50, 0.98, 0.01), 130, 760, 0.62),
    ("nonlinearviz_full_sequence.gif", "auto",
     t_range(0.02, 0.98, 0.01), 140, 620, 0.75),
]
POSTER_WIDTH = 1000

# union of (mode, t) jobs, poster ts included
JOBS = sorted({(mode, t) for _, mode, ts, _, _, pt in SEGMENTS
               for t in list(ts) + [pt]})


def width_ladder(start):
    widths = [start]
    w = start
    while w > 480:
        w = max(480, w - 80)
        widths.append(w)
    return widths


def raw_path(mode, t):
    return os.path.join(RAW_DIR, "%s_t%.3f.png" % (mode, t))


def http_ok(port, timeout=3):
    try:
        with urllib.request.urlopen(
            "http://localhost:%d/nonlinearviz/index.html" % port, timeout=timeout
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


def edge_cmd(port, mode, t, out_png, profile_dir):
    url = ("http://localhost:%d/nonlinearviz/index.html?t=%.3f&still=1&mode=%s"
           % (port, t, mode))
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


def run_edge(port, mode, t, out_png, profile_dir):
    os.makedirs(profile_dir, exist_ok=True)
    start = time.time()
    try:
        subprocess.run(edge_cmd(port, mode, t, out_png, profile_dir),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=SHOT_TIMEOUT_SEC, check=False)
    except Exception as exc:  # timeout etc.
        print("[capture] %s t=%.3f FAILED (%s)" % (mode, t, exc))
        return False, time.time() - start
    ok = os.path.isfile(out_png) and os.path.getsize(out_png) > 10000
    return ok, time.time() - start


def frame_ok(mode, t):
    p = raw_path(mode, t)
    return os.path.isfile(p) and os.path.getsize(p) > 10000


def capture_batch(port, jobs, profiles):
    """Capture jobs [(mode, t), ...] in parallel batches. Returns failed jobs."""
    pending = [j for j in jobs if not frame_ok(*j)]
    if not pending:
        print("[capture] all %d frames already present, skipping" % len(jobs))
        return []
    print("[capture] need %d frames, workers=%d" % (len(pending), len(profiles)))
    width = len(profiles)
    done, failed = 0, []
    for base in range(0, len(pending), width):
        batch = pending[base:base + width]
        t0 = time.time()
        procs = []
        for slot, (mode, t) in enumerate(batch):
            procs.append(subprocess.Popen(
                edge_cmd(port, mode, t, raw_path(mode, t), profiles[slot]),
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        for p in procs:
            try:
                p.wait(timeout=SHOT_TIMEOUT_SEC)
            except subprocess.TimeoutExpired:
                p.kill()
        for mode, t in batch:
            if frame_ok(mode, t):
                done += 1
            else:
                failed.append((mode, t))
        print("[capture] %d/%d done (batch %.1fs, failed so far: %s)"
              % (done, len(pending), time.time() - t0,
                 ["%s@%.3f" % f for f in failed]))
    still_failed = []
    for mode, t in failed:
        ok, el = run_edge(port, mode, t, raw_path(mode, t), profiles[0])
        print("[capture] retry %s t=%.3f ok=%s (%.1fs)" % (mode, t, ok, el))
        if not ok:
            still_failed.append((mode, t))
    return still_failed


def warm_profiles(port, profiles):
    procs, outs = [], []
    for slot, prof in enumerate(profiles):
        out = os.path.join(QA_DIR, "warmup_w%d.png" % slot)
        outs.append(out)
        procs.append(subprocess.Popen(
            edge_cmd(port, "auto", 0.25, out, prof),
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


def load_frame(mode, t, width):
    img = Image.open(raw_path(mode, t)).convert("RGB")
    img = img.crop(CROP_BOX)
    if img.size[0] != width:
        h = round(img.size[1] * width / img.size[0])
        img = img.resize((width, h), Image.LANCZOS)
    return img


_FRAME_CACHE = {}


def quantized_frame(mode, t, width, colors, dither=True):
    key = (mode, t, width, colors, dither)
    if key not in _FRAME_CACHE:
        im = load_frame(mode, t, width)
        n = colors if colors else 256
        im = im.quantize(colors=n, method=Image.MEDIANCUT,
                         dither=Image.FLOYDSTEINBERG if dither else Image.NONE)
        _FRAME_CACHE[key] = im.copy()
    return _FRAME_CACHE[key].copy()


def build_gif(name, mode, ts, duration_ms, width, colors, dither=True):
    frames = [quantized_frame(mode, t, width, colors, dither) for t in ts]
    out = os.path.join(ASSETS_DIR, name)
    frames[0].save(out, save_all=True, append_images=frames[1:],
                   duration=duration_ms, loop=0, optimize=True)
    return out


def build_poster(gif_name, mode, t):
    stem = gif_name[:-4]  # strip .gif
    out = os.path.join(POSTERS_DIR, stem + ".png")
    img = load_frame(mode, t, POSTER_WIDTH)
    img.save(out, optimize=True)
    return out


def extract_qa(gif_path, label):
    """Save first/middle/last frames of a GIF as QA PNGs; return info dict."""
    im = Image.open(gif_path)
    n = getattr(im, "n_frames", 1)
    infos = []
    for idx in sorted({0, n // 2, max(0, n - 1)}):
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
    ap.add_argument("--no-dither", action="store_true")
    ap.add_argument("--skip-capture", action="store_true",
                    help="assemble from existing raw frames only")
    args = ap.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(ASSETS_DIR, exist_ok=True)
    os.makedirs(POSTERS_DIR, exist_ok=True)

    port, server_proc = find_or_start_server(args.port)
    print("[plan] port=%d workers=%d width=%s colors=%d jobs=%d"
          % (port, args.workers, args.width or "per-segment",
             args.colors, len(JOBS)))
    try:
        if not args.skip_capture:
            tmp_root = tempfile.mkdtemp(prefix="edge-nonlinearviz-capture-")
            profiles = [os.path.join(tmp_root, "profile_w%d" % i)
                        for i in range(max(1, args.workers))]
            try:
                warm_profiles(port, profiles)
                failed = capture_batch(port, JOBS, profiles)
            finally:
                shutil.rmtree(tmp_root, ignore_errors=True)
            if failed:
                print("[capture] FAILED frames: %s" % ["%s@%.3f" % f for f in failed])
                missing = [j for j in JOBS if not frame_ok(*j)]
                if missing:
                    print("[abort] %d frames missing; not assembling" % len(missing))
                    return 1
        print("[assemble] crop=%s width=%s" % (CROP_BOX, args.width or "per-segment"))
        results = []
        for name, mode, ts, dur_ms, seg_width, poster_t in SEGMENTS:
            if args.width:
                widths = [args.width]
            else:
                widths = width_ladder(seg_width)
            out, used_width = None, None
            for width in widths:
                out = build_gif(name, mode, ts, dur_ms, width, args.colors,
                                dither=not args.no_dither)
                size = os.path.getsize(out)
                print("[gif] %-34s width=%d bytes=%d %s"
                      % (name, width, size,
                         "OVER-8MB!" if size > MAX_BYTES else "ok"))
                used_width = width
                if size <= MAX_BYTES:
                    break
                print("[gif] %-34s exceeds 8,000,000 B at width %d; retrying smaller"
                      % (name, width))
            poster = build_poster(name, mode, poster_t)
            info = extract_qa(out, name[:-4])
            info.update({"mode": mode, "t_range": (ts[0], ts[-1]),
                         "dur_ms": dur_ms, "width": used_width, "poster": poster,
                         "poster_t": poster_t})
            results.append(info)
            print("[gif] %-34s mode=%-7s frames=%3d duration=%5.2fs size=%.3f MB %s"
                  % (name, mode, info["n_frames"], info["duration_s"],
                     info["bytes"] / 1e6,
                     "OVER-8MB!" if info["bytes"] > MAX_BYTES else "ok"))
            print("      poster=%s (mode=%s t=%.2f, %d bytes)"
                  % (os.path.basename(poster), mode, poster_t,
                     os.path.getsize(poster)))
        print("[done] GIFs in %s ; posters in %s" % (ASSETS_DIR, POSTERS_DIR))
        for r in results:
            print("  %s mode=%s t=%s frames=%d dur=%.2fs bytes=%d wide=%d qa=%s"
                  % (os.path.basename(r["path"]), r["mode"], r["t_range"],
                     r["n_frames"], r["duration_s"], r["bytes"], r["width"],
                     [os.path.basename(p) for p in r["qa"]]))
        return 0
    finally:
        if server_proc is not None:
            server_proc.terminate()
            print("[server] stopped http.server we started")


if __name__ == "__main__":
    sys.exit(main())
