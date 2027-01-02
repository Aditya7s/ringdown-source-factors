#!/usr/bin/env python
"""Zero-token automated QA gate for the ringdown-source-factors website.

Verifies 6 dimensions before push/merge (exits 1 on any failure):
  1. Website & routing (DOM IDs, local links, media, vercel.json iframe safety)
  2. Graphs & data schema (all JSONs parse, sbi_explorer.json schema + finite cov)
  3. JS syntax (node --check across main site, all 9 showcases, and sbi/)
  4. Theme & visual consistency (monograph.css load order, 2px radius standard,
     custom range sliders, literal chart aliases, dynamic theme toggle labels)
  5. Text & math hygiene (no leaked local paths, dev jargon, or broken exponents)
  6. Mobile guardrails (viewport meta, touch-action: none, .sbi-topbar wrap, @media)

Run: python website/tests/check_assets.py
"""
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent
REPO = SITE.parent
fails = []

SHOWCASES = [
    ("binary", "binary-shader.js"),
    ("photon", "photon-viz.js"),
    ("ringdownviz", "ringdownviz.js"),
    ("horizonsviz", "horizonsviz.js"),
    ("excitationviz", "excitationviz.js"),
    ("nonlinearviz", "nonlinearviz.js"),
    ("foundationsviz", "foundationsviz.js"),
    ("surrogatesviz", "surrogatesviz.js"),
    ("mergersync", "mergersync.js"),
]


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not cond:
        fails.append(name)


html = (SITE / "index.html").read_text(encoding="utf-8")
monograph_css = (SITE / "css" / "monograph.css").read_text(encoding="utf-8")
sbi_html = (SITE / "sbi" / "index.html").read_text(encoding="utf-8")
guide_html = (SITE / "sbi" / "guide.html").read_text(encoding="utf-8")

# --- 1. Website & Routing ---
REQUIRED_IDS = [
    "bh-canvas", "bh-spin", "bh-tilt", "bh-speed", "bh-pause",
    "overtone-canvas", "ov-n", "ov-n-val", "ov-t0", "ov-t0-val", "ov-stats",
    "mismatch-canvas", "qnm-canvas", "qnm-spin", "qnm-spin-val",
    "factor-bars", "gallery-grid", "papers-grid",
]
for rid in REQUIRED_IDS:
    check(f"id #{rid} present", f'id="{rid}"' in html)

refs = re.findall(r'(?:src|href)="([^"]+)"', html)
missing = []
for ref in refs:
    if ref.startswith(("http://", "https://", "mailto:", "#", "data:")):
        continue
    path_part = ref.split("#")[0].split("?")[0]
    if path_part and not (SITE / path_part).resolve().exists():
        missing.append(ref)
check("all local src/href targets exist", not missing, f"missing={missing}")

vercel_cfg = REPO / "vercel.json"
if vercel_cfg.exists():
    vc = json.loads(vercel_cfg.read_text(encoding="utf-8"))
    check("vercel.json targets website/", vc.get("outputDirectory") == "website")
    check("vercel.json does not break iframe paths (no cleanUrls/trailingSlash)",
          vc.get("cleanUrls") is not True and vc.get("trailingSlash") is not False)

for sub, _ in SHOWCASES:
    check(f"showcase {sub}/index.html present", (SITE / sub / "index.html").exists())
check("sbi/index.html present", (SITE / "sbi" / "index.html").exists())
check("sbi/guide.html present", (SITE / "sbi" / "guide.html").exists())

# --- 2. Graphs & Data Schema ---
for jf in ["waveform", "coeffs", "mismatch", "qnm_spectrum", "factorization",
           "media", "papers", "sbi_phase2", "sbi_explorer"]:
    p = SITE / "data" / f"{jf}.json"
    ok, detail = p.exists(), ""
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
    miss_mp4 = [m["mp4"] for m in media if m.get("mp4") and not (SITE / m["mp4"]).exists()]
    check("media.json assets exist", not miss and len(media) >= 6, f"n={len(media)} missing={miss}")
    check("media.json mp4 assets exist", not miss_mp4 and sum(1 for m in media if m.get("mp4")) >= 30,
          f"mp4_missing={miss_mp4}")

sbi_exp = json.loads((SITE / "data" / "sbi_explorer.json").read_text(encoding="utf-8"))
for ev in ("gw150914", "gw250114_nr", "o5_high_snr", "precessing_nr"):
    ev_obj = sbi_exp.get("events", {}).get(ev, {})
    priors = ev_obj.get("priors", {})
    ok = True
    for pk in ("agnostic", "sxs_alpha1"):
        pobj = priors.get(pk, {})
        cov = pobj.get("cov_m_chi", [])
        pts = pobj.get("samples_m_chi", [])
        if not pts or len(cov) != 2 or not all(math.isfinite(x) for row in cov for x in row):
            ok = False
    check(f"sbi_explorer event '{ev}' schema+finite cov", ok)

# --- 3. JS Syntax ---
node = shutil.which("node")
if node:
    js_files = [
        "hero/blackhole.js", "js/core.js", "js/charts.js", "js/tabcharts.js",
        "js/gallery.js", "js/lightbox.js", "js/tabs.js", "js/runtime-config.js",
        "js/supabase-bridge.js", "sbi/sbi-explorer.js",
    ] + [f"{sub}/{jsf}" for sub, jsf in SHOWCASES]
    for js in js_files:
        p = SITE / js
        r = subprocess.run([node, "--check", str(p)], capture_output=True, text=True) if p.exists() else None
        check(f"node --check {js}", bool(r and r.returncode == 0), r.stderr.strip()[:200] if r else "missing")
else:
    print("SKIP node --check (node not on PATH)")

# --- 4. Theme & Visual Consistency (Single-Source Tokens) ---
tokens_css = (SITE / "css" / "tokens.css").read_text(encoding="utf-8")
showcase_ui_css = (SITE / "css" / "showcase-ui.css").read_text(encoding="utf-8")
check("tokens.css defines --radius", "--radius:" in tokens_css)
check("monograph.css imports tokens.css", 'tokens.css' in monograph_css)
check("showcase-ui.css imports tokens.css", 'tokens.css' in showcase_ui_css)
check("showcase-ui.css styles custom range track+thumb",
      "::-webkit-slider-runnable-track" in showcase_ui_css and "::-moz-range-track" in showcase_ui_css)
check("monograph.css loaded after animations.css in index.html",
      html.find("css/animations.css") < html.find("css/monograph.css"))
check("monograph.css loaded after </style> in sbi/index.html",
      sbi_html.find("</style>") < sbi_html.find("css/monograph.css"))
check("monograph.css loaded after </style> in sbi/guide.html",
      guide_html.find("</style>") < guide_html.find("css/monograph.css"))
check("monograph.css styles custom range track+thumb",
      "::-webkit-slider-runnable-track" in monograph_css and "::-moz-range-track" in monograph_css)

for alias in ("--text", "--foreground", "--muted-text", "--grid", "--axis", "--chart-panel"):
    bad = re.findall(rf"{alias}\s*:\s*var\(", tokens_css)
    check(f"tokens.css alias {alias} is literal (no var())", not bad)

for sub, _ in SHOWCASES:
    sh = (SITE / sub / "index.html").read_text(encoding="utf-8")
    check(f"showcase {sub} links showcase-ui.css after </style>",
          sh.find("</style>") < sh.find("../css/showcase-ui.css"))
    check(f"showcase {sub} loads showcase-theme.js",
          "../js/showcase-theme.js" in sh)
check("showcase-ui.css locks dark observatory backdrop",
      "--ink: #070a11;" in showcase_ui_css and "background: #070a11 !important;" in showcase_ui_css)
for proj_page in ("projects/index.html", "projects/sxs-source-factors.html", "projects/kerr-qnef.html"):
    pp = (SITE / proj_page).read_text(encoding="utf-8")
    check(f"{proj_page} exists and loads monograph.css after </style>",
          pp.find("</style>") < pp.find("../css/monograph.css"))
    check(f"{proj_page} theme button is not static 'Theme'", ">Theme</button>" not in pp)
    check(f"{proj_page} has viewport meta", 'name="viewport"' in pp)
project_page_css = (SITE / "css" / "project-page.css").read_text(encoding="utf-8")
check("project-page.css exists and styles unified KPI strip", ".proj-metrics" in project_page_css and ".sbi-metrics" in project_page_css)
for pp_rel in ("projects/index.html", "projects/sxs-source-factors.html", "projects/kerr-qnef.html", "sbi/index.html", "sbi/guide.html"):
    ppt = (SITE / pp_rel).read_text(encoding="utf-8")
    check(f"{pp_rel} loads project-page.css after monograph.css",
          ppt.find("css/monograph.css") < ppt.find("css/project-page.css"))
old_labels = []
for rel_l in ("index.html", "sbi/index.html", "sbi/guide.html", "projects/index.html", "projects/sxs-source-factors.html", "projects/kerr-qnef.html", "projects/project-a.js", "projects/project-c.js"):
    lt = (SITE / rel_l).read_text(encoding="utf-8")
    for lbl in ("Project A", "Project B", "Project C"):
        if lbl in lt:
            old_labels.append(f"{rel_l}: {lbl}")
check("all pages free of generic Project A/B/C labels", not old_labels, str(old_labels))
for data_f in ("data/project_a_sxs.json", "data/project_c_qnef.json"):
    try:
        json.loads((SITE / data_f).read_text(encoding="utf-8"))
        check(f"{data_f} exists+parses", True)
    except Exception as exc:
        check(f"{data_f} exists+parses", False, str(exc))
_nb = shutil.which("node")
if _nb:
    for js_extra in ("js/showcase-theme.js", "projects/project-a.js", "projects/project-c.js"):
        r = subprocess.run([_nb, "--check", str(SITE / js_extra)], capture_output=True, text=True)
        check(f"node --check {js_extra}", r.returncode == 0, r.stderr.strip())
check("showcase-ui.css bounds .honest-note popover",
      "overflow-y: auto" in showcase_ui_css and "max-height:" in showcase_ui_css)
for pop_sub in ("excitationviz", "surrogatesviz"):
    psh = (SITE / pop_sub / "index.html").read_text(encoding="utf-8")
    check(f"showcase {pop_sub} sets data-popover=left", 'data-popover="left"' in psh)
# Every external anchor in HTML must open in a new tab with noopener noreferrer
ext_bad = []
for rel_p in ["index.html", "sbi/index.html", "sbi/guide.html", "projects/index.html", "projects/sxs-source-factors.html", "projects/kerr-qnef.html"] + [f"{s}/index.html" for s, _ in SHOWCASES]:
    txt = (SITE / rel_p).read_text(encoding="utf-8")
    for m in re.finditer(r'<a\b[^>]*href=["\']https?://[^"\']+["\'][^>]*>', txt, re.I):
        tag = m.group(0)
        if 'target="_blank"' not in tag or 'noopener' not in tag or 'noreferrer' not in tag:
            ext_bad.append(f"{rel_p}: {tag[:80]}")
check("all external <a> links use target=_blank rel=noopener noreferrer", not ext_bad, str(ext_bad[:4]))

for label, content in [("sbi/index.html", sbi_html), ("sbi/guide.html", guide_html)]:
    # Allow 999px only on circular plot swatch classes
    stripped = re.sub(r"\.(?:sbi-)?swatch--circle\s*\{[^}]*\}", "", content)
    bad_r = re.findall(r"border-radius\s*:\s*(?:999px|1[248]px|20px)", stripped)
    check(f"{label} uses unified 2px border-radius", not bad_r, f"found={bad_r[:5]}")
    check(f"{label} theme button is not static 'Theme'", ">Theme</button>" not in content)

# --- 5. Text & Math Hygiene ---
FORBIDDEN = [
    r"D:\\.sxs", "docs/03c", "URL: ?t=0.5&still=1", "r\u2212\u00b3/\u00b2", "|h<sub>22|</sub>",
    "no external CDNs", "python -m http.server", "stage-05", "InconsistentVersionWarning",
    "Provenance: <code>data/",
]
for token in FORBIDDEN:
    check(f"index.html free of '{token}'", token not in html)

# --- 6. Mobile Guardrails ---
for name, content in [("index.html", html), ("sbi/index.html", sbi_html), ("sbi/guide.html", guide_html)]:
    check(f"{name} has viewport meta", 'name="viewport"' in content)
check("sbi/index.html .sbi-topbar wraps on mobile",
      bool(re.search(r"\.sbi-topbar\s*\{[^}]*flex-wrap\s*:\s*wrap", sbi_html, re.S)))
check("monograph.css has @media (max-width: 720px)", "@media (max-width: 720px)" in monograph_css)
for sub, _ in SHOWCASES:
    sh = (SITE / sub / "index.html").read_text(encoding="utf-8")
    check(f"showcase {sub} has viewport + touch-action: none",
          'name="viewport"' in sh and "touch-action: none" in sh)

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILURES: ' + str(fails)}")
sys.exit(1 if fails else 0)
