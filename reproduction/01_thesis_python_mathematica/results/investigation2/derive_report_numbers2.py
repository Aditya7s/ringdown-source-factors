#!/usr/bin/env python
import csv, json
from pathlib import Path
HERE = Path(__file__).resolve().parent
def rows(f): return list(csv.DictReader(open(HERE/f)))
def show(title, obj): print("\n===",title,"==="); print(json.dumps(obj,indent=1,default=str))
summ=json.loads((HERE/"investigation2_summary.json").read_text())
show("v2 exact scans N0/N7", summ["v2_extraction_scans_exact"])
show("interorder exact 60", {k:v["60"] for k,v in summ["interorder_exact"].items()})
show("interorder exact 30/50 phasemax", {k:{t:{kk:v[t][kk] for kk in ["mismatch_phasemax","rms_delta","rms_delta_perp","delta_over_signal_sq"]} for t in ["30","50","60"]} for k,v in summ["interorder_exact"].items()})
show("window variants exact", summ["window_fit_variants_exact"])
show("offset d exact N0/N7 rows", {t:{n:summ["offset_d_nomemory_exact"][t][n] for n in ["0","7"]} for t in ["0","30","50","60"]})
show("nomemory exact mismatch/resid", {t:{n:{kk:summ["nomemory_exact"][t][n][kk] for kk in ["mismatch","resid_rms","signal_rms"]} for n in ["0","7"]} for t in ["0","30","50","60"]})
show("budget rows", summ["signal_noise_budget"])
# scan nearest values file
fin=rows("final_mismatch_plot.csv")
for tq in [0,10,20,30,40,50,60]:
    r=min(fin,key=lambda r:abs(float(r["t0_over_M"])-tq))
    print(f"scan nearest t0={r['t0_over_M']} nomemN7={r['nomemory_N7']} nomemN0={r['nomemory_N0']} rawN7={r['raw_N7']} fres={r['floor_resolution']} fext={r['floor_extraction']} G7={r['giesler_digitized_N7']} G0={r['giesler_digitized_N0']}")
# offset scan at 50/60 d_abs
off=rows("offset_d_nomemory.csv")
for tq in [30,50,60]:
    r=min(off,key=lambda r:abs(float(r["t0_over_M"])-tq)); print("offset scan nearest",tq,r)
# window variants scan at exact-ish
wv=rows("window_fit_variants_nomemory.csv")
for v in sorted(set(r["variant"] for r in wv)):
    for tq in [30,50,60]:
        r=min([x for x in wv if x["variant"]==v],key=lambda r:abs(float(r["t0_over_M"])-tq))
        print(v,tq,"scan_t0",r["t0_over_M"],r["tfit_end"],r["teval_end"],"N0",r["mismatch_N0"],"N7",r["mismatch_N7"])
# giesler at t0s
show("giesler at_t0s", rows("giesler_digitized_at_t0s.csv"))
# ratios ours/Giesler at exact interp: use nomem scan interp log? just nearest scan for 30/50 + exact fits
print("\nRatios nomem exact vs Giesler interp at 0,30,50:")
gies={int(float(r["t0_minus_tpeak_M"])):r for r in rows("giesler_digitized_at_t0s.csv")}
for tq in [0,30,50]:
    for N in [0,7]:
        ours=summ["nomemory_exact"][str(tq)][str(N)]["mismatch"]
        g=float(gies[tq][f"giesler_N{N}"])
        print(tq,N,ours,g,ours/g)
for tq in [10,20,40]:
    # ours scan nearest
    r=min(fin,key=lambda r:abs(float(r["t0_over_M"])-tq))
    print(tq,"scan",r["t0_over_M"],"N7 ratio",float(r["nomemory_N7"])/float(gies[tq]["giesler_N7"]),"N0 ratio",float(r["nomemory_N0"])/float(gies[tq]["giesler_N0"]))
