import json, csv, math
from pathlib import Path
H=Path(__file__).parent
s=json.loads((H/"investigation_summary.json").read_text())
ex=s["mismatch_exact_t0_fixed90"]
for name in ["raw_v3","nomemory_v3","v2"]:
    for t0 in ["0","30","60"]:
        print(name, t0, "N0=%.3e N7=%.3e"%(ex[name][t0]["0"], ex[name][t0]["7"]))
    print(" ratio60/0 N7", ex[name]["60"]["7"]/ex[name]["0"]["7"], "60/30 N7", ex[name]["60"]["7"]/ex[name]["30"]["7"])
    print(" ratio60/0 N0", ex[name]["60"]["0"]/ex[name]["0"]["0"])
print("nomem/raw t60 N7", ex["nomemory_v3"]["60"]["7"]/ex["raw_v3"]["60"]["7"], "reduction factor raw/nomem", ex["raw_v3"]["60"]["7"]/ex["nomemory_v3"]["60"]["7"])
print("nomem/raw t60 N0 red", ex["raw_v3"]["60"]["0"]/ex["nomemory_v3"]["60"]["0"])
print("v2/raw t60 N7 red", ex["raw_v3"]["60"]["7"]/ex["v2"]["60"]["7"])
print("nomem/v2 t60 N7", ex["nomemory_v3"]["60"]["7"]/ex["v2"]["60"]["7"], "t30", ex["nomemory_v3"]["30"]["7"]/ex["v2"]["30"]["7"], "t0", ex["nomemory_v3"]["0"]["7"]/ex["v2"]["0"]["7"])
print("nomem/raw t0 N7", ex["nomemory_v3"]["0"]["7"]/ex["raw_v3"]["0"]["7"])
w=s["window_variants_nomemory_v3"]
for v in w:
    print(v, "t0=0 N7 %.3e t30 %.3e t60 %.3e  N0 t60 %.3e"%(w[v]["exact"]["0"]["7"], w[v]["exact"]["30"]["7"], w[v]["exact"]["60"]["7"], w[v]["exact"]["60"]["0"]))
print("win80/win90 nomem t60 N7", w["fixed_duration_80"]["exact"]["60"]["7"]/w["fixed_end_90"]["exact"]["60"]["7"])
print("win30 t30 / win90 t30 N7", w["fixed_duration_30"]["exact"]["30"]["7"]/w["fixed_end_90"]["exact"]["30"]["7"])
r=s["resolution_lev5_vs_lev6"]
print("res phase phi deg", r["phase_offset_deg_global_0_60"], "best shift", r["best_pure_time_shift_M_over_0_60"], r["best_pure_time_shift_rms_delta_0_60"])
for b,v in r["binned_rms"].items():
    print(b, "rmsH=%.3e rmsD_naive=%.3e relN=%.3f rmsD_phase=%.3e relP=%.3e"%(v["rms_h6"],v["rms_delta_naive"],v["rel_rms_delta_naive"],v["rms_delta_phase_aligned"],v["rel_rms_delta_phase_aligned"]))
for t0 in ["0","30","60"]:
    print("res t0",t0, r["mismatch_exact_t0"][t0])
print("fit nomem t60 N7 / res phasemax60", ex["nomemory_v3"]["60"]["7"]/r["mismatch_exact_t0"]["60"]["phasemax_perwindow"])
print("fit nomem t60 N7 / res phaseglobal60", ex["nomemory_v3"]["60"]["7"]/r["mismatch_exact_t0"]["60"]["phase_aligned_global"])
lm=s["late_time_h22_means"]
for k in lm:
    print(k, ">100 mean_abs=%.3e rms=%.3e  >120 mean_abs=%.3e rms=%.3e"%(lm[k][">100"]["mean_abs"],lm[k][">100"]["rms"],lm[k][">120"]["mean_abs"],lm[k][">120"]["rms"]))
print("mem comp >100", s["memory_component_h22_raw_minus_nomem"]["bins"][">100"])
print("plateau", s["plateau_metrics_fixed90"])
# residual absolute estimate at 60-90: mismatch 2.12e-5 -> rel resid sqrt(2*mm)
print("rel resid nomem60 N7 approx sqrt(2*mm)", math.sqrt(2*ex["nomemory_v3"]["60"]["7"]), "abs x rmsH60-90 2.59e-3 =", math.sqrt(2*ex["nomemory_v3"]["60"]["7"])*2.591e-3)
print("rel resid raw60 N7", math.sqrt(2*ex["raw_v3"]["60"]["7"]))
