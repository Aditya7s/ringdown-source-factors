#!/usr/bin/env python3
"""QA-only CDP check for mergersync (not part of the capture pipeline).

Launches headless Edge with remote debugging, loads
mergersync/index.html?t=0.66&still=1&view=spec, collects console/log/
runtime exception events, and verifies:
  * window.__MSYNC_STATS__ == {playing:false, u:0.66, tRel:0, view:'spec'}
  * the iframe BinaryMerger API is driven by the parent: after the parent
    sets u (via scrub), iframe getState().t matches (child clock paused)
  * Play leaves still mode and u advances; Pause stops it
  * chirp view toggle + ?view=chirp stats
  * mobile emulation (420x900): no horizontal overflow
Screenshots go to website/mergersync/qa/. Exits non-zero on any failure
or console error. Reuses (never kills) the http server on --port.

Usage: python qa_cdp.py [--port 8123]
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
CDP_PORT = 9233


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
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        return mid

    def pump(self, seconds):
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
            self.events.append(msg)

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
            "expression": expr, "returnByValue": True, "awaitPromise": False})
        result = resp.get("result", {}).get("result", {})
        if "value" in result:
            return result["value"]
        return {"_raw": result}

    def screenshot(self, path):
        resp = self.call("Page.captureScreenshot", {"format": "png"})
        with open(path, "wb") as f:
            f.write(base64.b64decode(resp["result"]["data"]))
        return path


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=8123)
    args = ap.parse_args()
    os.makedirs(QA_DIR, exist_ok=True)
    profile = tempfile.mkdtemp(prefix="edge-msync-cdp-")
    proc = subprocess.Popen([
        EDGE, "--headless=new", "--hide-scrollbars", "--no-first-run",
        "--disable-sync", "--user-data-dir=" + profile,
        "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        "--window-size=1180,760", "--remote-debugging-port=%d" % CDP_PORT,
        "--remote-allow-origins=*", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    failures = []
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
        cdp.call("Page.enable"); cdp.call("Runtime.enable"); cdp.call("Log.enable")

        base = "http://localhost:%d/mergersync/index.html" % args.port
        cdp.call("Page.navigate", {"url": base + "?t=0.66&still=1&view=spec"})
        cdp.pump(6.0)

        s = cdp.evaluate(
            "JSON.stringify({stats: window.__MSYNC_STATS__ || null,"
            " sync: (window.MergerSync ? window.MergerSync.computeState(0.25) : null),"
            " child: (function(){try{var f=document.getElementById('msync-binary-iframe');"
            " var w=f.contentWindow; return w && w.BinaryMerger ?"
            " {t: w.BinaryMerger.getState().t, sep: w.BinaryMerger.getState().sep} : null;}"
            "catch(e){return 'ERR:'+e.message;}})()"
            "})")
        print("[still t=0.66 spec] %s" % s)
        try:
            d = json.loads(s)
            st, ch = d["stats"], d["child"]
            if not (st["playing"] is False and abs(st["u"] - 0.66) < 1e-9
                    and abs(st["tRel"]) < 1e-9 and st["view"] == "spec"):
                failures.append("stats mismatch at t=0.66 still: %s" % st)
            if not (isinstance(ch, dict) and abs(ch["t"] - 0.66) < 0.005):
                failures.append("iframe not driven to 0.66: %s" % ch)
        except Exception as e:
            failures.append("parse stats: %s (%s)" % (e, s))
        cdp.screenshot(os.path.join(QA_DIR, "cdp_spec_t066.png"))

        # parent drives iframe via scrub: set u=0.85, child getState must follow
        cdp.evaluate(
            "(function(){var s=document.getElementById('msync-scrub');"
            " s.value='850'; s.dispatchEvent(new Event('input',{bubbles:true}));})()")
        cdp.pump(1.5)
        s = cdp.evaluate(
            "JSON.stringify({stats: window.__MSYNC_STATS__,"
            " childT: (function(){try{return document.getElementById('msync-binary-iframe')"
            ".contentWindow.BinaryMerger.getState().t;}catch(e){return 'ERR';}})()})")
        print("[after scrub to 0.85] %s" % s)
        try:
            d = json.loads(s)
            if not (abs(d["stats"]["u"] - 0.85) < 1e-9 and abs(d["childT"] - 0.85) < 0.005):
                failures.append("scrub->setT drive mismatch: %s" % d)
        except Exception as e:
            failures.append("parse scrub: %s" % e)

        # play advances, pause stops
        cdp.evaluate("document.getElementById('msync-playpause').click()")
        cdp.pump(2.0)
        u_play = cdp.evaluate("window.__MSYNC_STATS__.u")
        cdp.evaluate("document.getElementById('msync-playpause').click()")
        cdp.pump(0.3)
        u_pause1 = cdp.evaluate("window.__MSYNC_STATS__.u")
        cdp.pump(1.2)
        u_pause2 = cdp.evaluate("window.__MSYNC_STATS__.u")
        print("[play] u after 2s play=%.4f paused1=%.4f paused2=%.4f" % (u_play, u_pause1, u_pause2))
        if not (u_play > 0.85):
            failures.append("play did not advance u from 0.85: %s" % u_play)
        if abs(u_pause2 - u_pause1) > 1e-6:
            failures.append("pause did not stop u: %s -> %s" % (u_pause1, u_pause2))

        # view toggle to chirp (same clock)
        cdp.evaluate("document.getElementById('msync-view-chirp').click()")
        cdp.pump(1.0)
        s = cdp.evaluate("JSON.stringify(window.__MSYNC_STATS__)")
        print("[chirp toggle] %s" % s)
        try:
            if json.loads(s)["view"] != "chirp":
                failures.append("view toggle failed: %s" % s)
        except Exception:
            failures.append("parse view: %s" % s)
        cdp.screenshot(os.path.join(QA_DIR, "cdp_chirp.png"))

        # mobile emulation: stacked layout, no horizontal overflow
        cdp.call("Emulation.setDeviceMetricsOverride", {
            "width": 420, "height": 900, "deviceScaleFactor": 1, "mobile": True})
        cdp.pump(1.5)
        s = cdp.evaluate(
            "JSON.stringify({innerW: window.innerWidth,"
            " scrollW: document.documentElement.scrollWidth,"
            " bodyScrollW: document.body.scrollWidth,"
            " worst: (function(){var out=[]; var els=document.querySelectorAll('*');"
            " for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();"
            " if(r.right>window.innerWidth+1 && r.width>0){out.push(els[i].tagName+'.'+"
            "(els[i].className||'')+' right='+Math.round(r.right)+' w='+Math.round(r.width));}}"
            " return out.slice(0,8);})()"
            "})")
        print("[mobile 420] %s" % s)
        try:
            d = json.loads(s)
            if d["scrollW"] > d["innerW"] + 1:
                failures.append("mobile horizontal overflow: %s" % d)
        except Exception as e:
            failures.append("parse mobile: %s" % e)
        cdp.screenshot(os.path.join(QA_DIR, "cdp_mobile.png"))
        cdp.call("Emulation.clearDeviceMetricsOverride", {})

        errors = []
        for ev in cdp.events:
            method = ev.get("method", "")
            params = ev.get("params", {})
            if method == "Runtime.exceptionThrown":
                errors.append("exception: %s" % json.dumps(params)[:400])
            elif method == "Runtime.consoleAPICalled":
                if params.get("type") in ("error", "assert"):
                    errors.append("console.%s: %s" % (params.get("type"), json.dumps(params)[:400]))
            elif method == "Log.entryAdded":
                entry = params.get("entry", {})
                if entry.get("level") == "error":
                    errors.append("log error: %s" % json.dumps(entry)[:400])
        print("[console] %d error(s)" % len(errors))
        for e in errors:
            print("  ERR %s" % e)
            failures.append(e)
        print("[failures] %d" % len(failures))
        for f in failures:
            print("  FAIL %s" % f)
        return 1 if failures else 0
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
        import shutil
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
