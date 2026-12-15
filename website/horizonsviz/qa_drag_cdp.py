#!/usr/bin/env python3
"""QA-only CDP check for horizonsviz (not part of the capture pipeline).

Launches headless Edge with remote debugging, loads
horizonsviz/index.html?t=0.5&still=1, collects console/log/runtime
exception events, screenshots, performs a real mouse drag on the canvas
(Input.dispatchMouseEvent), screenshots again, and reports
window.__HZ_STATS__. Exits non-zero if any console error / exception was
seen. Reuses (never kills) the http server on --port.

Usage: python qa_drag_cdp.py [--port 8123] [--t 0.5]
"""

import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request

import websocket  # websocket-client

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
QA_DIR = os.path.join(SCRIPT_DIR, "qa")
CDP_PORT = 9231


def http_json(url, timeout=3):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


class CDP:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=10)
        self.next_id = 1
        self.events = []

    def send(self, method, params=None):
        mid = self.next_id
        self.next_id += 1
        self.ws.send(json.dumps({"id": mid, "method": method,
                                 "params": params or {}}))
        return mid

    def pump(self, seconds):
        """Collect messages for `seconds`, storing events."""
        end = time.time() + seconds
        self.ws.settimeout(0.4)
        while time.time() < end:
            try:
                raw = self.ws.recv()
            except Exception:
                continue
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            if "method" in msg:
                self.events.append(msg)
            else:
                self.events.append({"_response": msg})

    def call(self, method, params=None, timeout_sec=15):
        mid = self.send(method, params)
        end = time.time() + timeout_sec
        self.ws.settimeout(0.5)
        while time.time() < end:
            try:
                raw = self.ws.recv()
            except Exception:
                continue
            msg = json.loads(raw)
            if msg.get("method"):
                self.events.append(msg)
                continue
            if msg.get("id") == mid:
                return msg
        raise TimeoutError("CDP call timed out: %s" % method)

    def evaluate(self, expr):
        resp = self.call("Runtime.evaluate", {
            "expression": expr,
            "returnByValue": True,
            "awaitPromise": False,
        })
        result = resp.get("result", {}).get("result", {})
        if "value" in result:
            return result["value"]
        return {"_raw": result}

    def screenshot(self, path):
        resp = self.call("Page.captureScreenshot", {"format": "png"})
        data = resp["result"]["data"]
        with open(path, "wb") as f:
            f.write(base64.b64decode(data))
        return path


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=8123)
    ap.add_argument("--t", default="0.5")
    ap.add_argument("--disable-webgl", action="store_true",
                    help="launch Edge with --disable-webgl (2D fallback test)")
    args = ap.parse_args()

    os.makedirs(QA_DIR, exist_ok=True)
    profile = tempfile.mkdtemp(prefix="edge-hz-cdp-")
    proc = subprocess.Popen([
        EDGE,
        "--headless=new",
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-sync",
        "--user-data-dir=" + profile,
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--window-size=1300,800",
        "--remote-debugging-port=%d" % CDP_PORT,
        "--remote-allow-origins=*",
        "about:blank",
    ] + (["--disable-webgl"] if args.disable_webgl else []), \
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    ws_url = None
    try:
        for _ in range(60):
            try:
                targets = http_json("http://localhost:%d/json/list" % CDP_PORT)
                for tg in targets:
                    if tg.get("type") == "page" and tg.get("webSocketDebuggerUrl"):
                        ws_url = tg["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                pass
            time.sleep(0.5)
        if not ws_url:
            print("FAIL: no CDP page target")
            return 1

        cdp = CDP(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Log.enable")

        url = "http://localhost:%d/horizonsviz/index.html?t=%s&still=1" % (
            args.port, args.t)
        cdp.call("Page.navigate", {"url": url})
        cdp.pump(4.0)

        stats_before = cdp.evaluate(
            "JSON.stringify({stats: window.__HZ_STATS__ || null,"
            " canvas: (function(){var c=document.getElementById("
            "'horizonsviz-canvas'); return c ? [c.width, c.height, "
            "c.dataset.t] : null;})(),"
            " play: document.getElementById('horizonsviz-playpause')"
            " ? document.getElementById('horizonsviz-playpause')"
            ".textContent : null,"
            " state: (window.HorizonsViz ? window.HorizonsViz"
            ".computeState(0.62) : null)})")
        print("[stats before drag] %s" % stats_before)

        before_path = os.path.join(QA_DIR, "drag_before.png")
        cdp.screenshot(before_path)
        print("[shot] %s" % before_path)

        # real mouse drag across the canvas -> pointer events in the page
        for fire in (
            {"type": "mousePressed", "x": 650, "y": 300, "button": "left",
             "buttons": 1, "clickCount": 1},
            {"type": "mouseMoved", "x": 750, "y": 260, "button": "left",
             "buttons": 1},
            {"type": "mouseMoved", "x": 880, "y": 210, "button": "left",
             "buttons": 1},
            {"type": "mouseReleased", "x": 880, "y": 210, "button": "left",
             "buttons": 0, "clickCount": 1},
        ):
            cdp.call("Input.dispatchMouseEvent", fire)
            cdp.pump(0.4)

        after_path = os.path.join(QA_DIR, "drag_after.png")
        cdp.screenshot(after_path)
        print("[shot] %s" % after_path)

        stats_after = cdp.evaluate(
            "JSON.stringify({stats: window.__HZ_STATS__ || null})")
        print("[stats after drag] %s" % stats_after)

        # play-button test: leaves still mode, t should advance
        cdp.evaluate(
            "document.getElementById('horizonsviz-playpause').click()")
        cdp.pump(2.0)
        stats_play = cdp.evaluate(
            "JSON.stringify({stats: window.__HZ_STATS__ || null,"
            " play: document.getElementById('horizonsviz-playpause')"
            ".textContent})")
        print("[stats after Play click] %s" % stats_play)

        errors = []
        for ev in cdp.events:
            method = ev.get("method", "")
            params = ev.get("params", {})
            if method == "Runtime.exceptionThrown":
                errors.append("exception: %s" % json.dumps(params)[:400])
            elif method == "Runtime.consoleAPICalled":
                if params.get("type") in ("error", "assert"):
                    errors.append("console.%s: %s" % (
                        params.get("type"), json.dumps(params)[:400]))
            elif method == "Log.entryAdded":
                entry = params.get("entry", {})
                if entry.get("level") == "error":
                    errors.append("log error: %s" % json.dumps(entry)[:400])

        print("[console] %d error(s)" % len(errors))
        for e in errors:
            print("  ERR %s" % e)
        return 1 if errors else 0
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
        import shutil
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
