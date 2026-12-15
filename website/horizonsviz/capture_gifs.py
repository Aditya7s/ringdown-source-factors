#!/usr/bin/env python3
"""Capture GIF animations from the horizon-merger WebGL page (horizonsviz/index.html).

Adapted from ../binary/capture_gifs.py (and ../ringdownviz/capture_gifs.py):
same pipeline, same contract, same guardrails.

Pipeline (reproducible):
  1. Serve website/ over http (reuse a server already responding on the
     requested port, else start `python -m http.server` there; fall back
     8123 -> 8125). Never kill a pre-existing server.
  2. For each timeline value t, render ONE deterministic still frame with
     Edge headless (--use-angle=swiftshader) at ?t=<t>&still=1, per the
     page contract (horizonsviz.js: stillMode renders a single frame, no
     rAF loop; every shader uniform — including the auto-orbit camera,
     which is azimuthBase(t)/elevationBase(t) plus a zero drag offset in
     still mode — is a pure function of t).
  3. Crop/resize/quantize with Pillow and assemble segment GIFs:
        horizonsviz_inspiral.gif       t in [0.02, 0.55]  (Orbit+Inspiral+Touch)
        horizonsviz_merger.gif         t in [0.50, 0.85]  (plunge -> merge -> settling)
        horizonsviz_full_sequence.gif  t in [0.02, 0.98]  (whole timeline)
     GIFs go to website/assets/ (<8 MB each, 540-640 px wide). Posters
     (one representative still per GIF, 1000 px wide) go to
     website/assets/posters/horizonsviz_*.png. Raw frames + QA extracts
     go to website/horizonsviz/qa-capture/.
     NOTE: capture_batch() skips frames already on disk — if the shader
     or page changes, delete qa-capture/frames_raw/ before re-capturing.

Stage boundaries are taken from the page itself (horizonsviz.js STAGES,
verified in Node): Orbit 0.00-0.20, Inspiral 0.20-0.35, Touch 0.35-0.55,
Merge 0.55-0.70, Settling 0.70-1.00. Touching (sep = r1+r2 = 1.961M)
occurs near t=0.54; the smooth-min neck peaks near t=0.62; the centers
coincide and the schematic area reaches Af at t=0.70.

Frame set actually captured (union, sorted):
  * t = 0.02..0.98 step 0.01                 (97 frames)
  * plus half-steps 0.005 from 0.30 to 0.90  (densifying the plunge/merge
    where the orbital phase advances fastest, and the settling wobble
    whose visual period is 0.075 in t)
  Total ~157 unique frames.

Crop box: the canvas is `position:absolute; inset:0` inside .canvas-wrap
and the stage/transport stack below it is retained deliberately (as in
the binary captures): no rectangular crop can exclude the chrome without
amputating the horizons at wide separation, and the retained stage pill
+ separation/area readouts make each GIF's stage range self-verifying.
CROP_BOX is the full 1180x760 screenshot.

Edge invocation mirrors the binary script: --no-first-run, --disable-sync,
per-worker --user-data-dir under the system temp dir, each profile warmed
with one discarded capture (first-run profiles lay out slightly
differently; mixing them would make the panels jump between GIF frames).

Usage:
  python capture_gifs.py [--workers 3] [--width 640] [--colors 256]
      [--port 8123] [--skip-capture] [--test-ts 0.20,0.50,0.62,0.85]
"""

import argparse
import concurrent.futures  # noqa: F401  (kept for parity with binary script)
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

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))          # website/horizonsviz
WEBSITE_DIR = os.path.dirname(SCRIPT_DIR)                        # website
ASSETS_DIR = os.path.join(WEBSITE_DIR, "assets")                 # website/assets
POSTERS_DIR = os.path.join(ASSETS_DIR, "posters")
QA_DIR = os.path.join(SCRIPT_DIR, "qa-capture")
RAW_DIR = os.path.join(QA_DIR, "frames_raw")

WINDOW_SIZE = "1180,760"
CROP_BOX = (0, 0, 1180, 760)   # full screenshot (chrome retained, see docstring)
VIRTUAL_TIME_BUDGET = "12000"
SHOT_TIMEOUT_SEC = 120
MAX_BYTES = 8 * 1024 * 1024
POSTER_WIDTH = 1000


def t_range(t0, t1, step):
    out, t = [], t0
    while t <= t1 + 1e-9:
        out.append(round(t, 3))
        t += step
    return out


# ---- frame set ------------------------------------------------------------
BASE_TS = t_range(0.02, 0.98, 0.01)          # 97 frames
EXTRA_TS = t_range(0.30, 0.90, 0.005)        # half-steps in plunge/merge/settling
ALL_TS = sorted(set(BASE_TS) | set(EXTRA_TS))

# ---- segments: (filename, t_min, t_max, duration_ms_per_frame, width_px, poster_t)
SEGMENTS = [
    ("horizonsviz_inspiral.gif",      0.02, 0.55, 120, 640, 0.20),
    ("horizonsviz_merger.gif",        0.50, 0.85, 110, 640, 0.62),
    ("horizonsviz_full_sequence.gif", 0.02, 0.98, 100, 560, 0.85),
]


def raw_path(t):
    return os.path.join(RAW_DIR, "frame_t%.3f.png" % t)


def test_path(t):
    return os.path.join(QA_DIR, "test_t%.3f.png" % t)


def http_ok(port, timeout=3):
    try:
        with urllib.request.urlopen(
            "http://localhost:%d/horizonsviz/index.html" % port, timeout=timeout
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
    url = "http://localhost:%d/horizonsviz/index.html?t=%.3f&still=1" % (port, t)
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


def frame_ok(path):
    return os.path.isfile(path) and os.path.getsize(path) > 10000


def capture_batch(port, ts, profiles, path_fn):
    """Capture ts in parallel batches; profiles[i] is used for slot i.

    Returns list of t values that failed (after one sequential retry).
    """
    pending = [t for t in ts if not frame_ok(path_fn(t))]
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
            out = path_fn(t)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            procs.append(subprocess.Popen(
                edge_cmd(port, t, out, profiles[slot]),
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        for p in procs:
            try:
                p.wait(timeout=SHOT_TIMEOUT_SEC)
            except subprocess.TimeoutExpired:
                p.kill()
        for t in batch:
            if frame_ok(path_fn(t)):
                done += 1
            else:
                failed.append(t)
        print("[capture] %d/%d done (batch %.1fs, failed so far: %s)"
              % (done, len(pending), time.time() - t0,
                 ["%.3f" % t for t in failed]))
    # sequential retry with the first (warm) profile
    still_failed = []
    for t in failed:
        ok, el = run_edge(port, t, path_fn(t), profiles[0])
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
                    help="comma list of t values to capture only, as QA test "
                         "frames (no assembly; written outside frames_raw/)")
    args = ap.parse_args()

    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(ASSETS_DIR, exist_ok=True)
    os.makedirs(POSTERS_DIR, exist_ok=True)

    if args.test_ts:
        ts = [float(x) for x in args.test_ts.split(",") if x.strip()]
        path_fn = test_path
    else:
        ts = ALL_TS
        path_fn = raw_path

    port, server_proc = find_or_start_server(args.port)
    print("[plan] port=%d workers=%d width=%s colors=%d frames=%d test=%s"
          % (port, args.workers, args.width or "per-segment",
             args.colors, len(ts), bool(args.test_ts)))
    try:
        if not args.skip_capture:
            tmp_root = tempfile.mkdtemp(prefix="edge-horizonsviz-capture-")
            profiles = [os.path.join(tmp_root, "profile_w%d" % i)
                        for i in range(max(1, args.workers))]
            try:
                warm_profiles(port, profiles)
                failed = capture_batch(port, ts, profiles, path_fn)
            finally:
                shutil.rmtree(tmp_root, ignore_errors=True)
            if failed:
                print("[capture] FAILED frames: %s" % ["%.3f" % t for t in failed])
                missing = [t for t in ts if not frame_ok(path_fn(t))]
                if missing:
                    print("[abort] %d frames missing; not assembling" % len(missing))
                    return 1
        if args.test_ts:
            print("[test] captured: %s" % ["%.3f" % t for t in ts])
            return 0

        print("[assemble] crop=%s width=%s" % (CROP_BOX, args.width or "per-segment"))
        results = []
        for name, t0, t1, dur_ms, seg_width, poster_t in SEGMENTS:
            seg_ts = [t for t in ALL_TS if t0 - 1e-9 <= t <= t1 + 1e-9]
            width = args.width or seg_width
            out = build_gif(name, seg_ts, dur_ms, width, args.colors,
                            dither=not args.no_dither)
            poster = build_poster(name, poster_t)
            info = extract_qa(out, name.replace(".gif", ""))
            info["t_range"] = (t0, t1)
            info["dur_ms"] = dur_ms
            info["width"] = width
            info["poster"] = poster
            info["poster_t"] = poster_t
            results.append(info)
            print("[gif] %-30s frames=%3d duration=%5.2fs size=%.2f MB %s"
                  % (name, info["n_frames"], info["duration_s"],
                     info["bytes"] / 1e6,
                     "OVER-8MB!" if info["bytes"] > MAX_BYTES else "ok"))
            print("      poster=%s (t=%.2f, %d bytes)"
                  % (os.path.basename(poster), poster_t,
                     os.path.getsize(poster)))
        print("[done] GIFs in %s ; posters in %s" % (ASSETS_DIR, POSTERS_DIR))
        for r in results:
            print("  %s t=%s frames=%d dur=%.2fs bytes=%d wide=%d qa=%s"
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
