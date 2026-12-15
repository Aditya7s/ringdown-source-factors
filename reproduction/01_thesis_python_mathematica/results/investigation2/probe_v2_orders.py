#!/usr/bin/env python
import os, pathlib, csv, json
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
import numpy as np, h5py
_trapz = getattr(np, "trapezoid", None) or np.trapz
base = pathlib.Path("/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5")
if not base.exists():
    base = pathlib.Path(r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5")
print("file", base, base.exists())
orders = ["Extrapolated_N2", "Extrapolated_N3", "Extrapolated_N4", "OutermostExtraction"]
data={}
with h5py.File(str(base),"r") as f:
    print("groups", list(f.keys()))
    for g in f.keys():
        print(g, list(f[g].attrs.items()) if hasattr(f[g],'attrs') else '')
        try:
            hist = f[f"{g}.dir/History.txt"][()]
            print(" history:", hist[:500] if isinstance(hist, bytes) else str(hist)[:500])
        except Exception as e:
            print(" hist err", e)
    for o in orders:
        a = f[f"{o}.dir/Y_l2_m2.dat"][:]
        t,h = a[:,0], a[:,1]+1j*a[:,2]
        i=int(np.argmax(np.abs(h)))
        data[o]=(t,h,i)
        print(o, "n",len(t),"t range",t[0],t[-1],"peak idx",i,"tpeak",t[i],"peak|h|",abs(h[i]), "phase_deg", np.degrees(np.angle(h[i])))
        print("  late >120 mean", np.mean(h[t-t[i]>120]), "rms60-90 rel", np.sqrt(np.mean(np.abs(h[(t-t[i]>=60)&(t-t[i]<=90)])**2)))
# check t grids identical?
ts=[data[o][0] for o in orders]
for o in orders[1:]:
    print("tgrid equal vs N2", o, np.array_equal(ts[0], data[o][0]), np.max(np.abs(ts[0]-data[o][0])) if len(ts[0])==len(data[o][0]) else "len diff")
# deltas: align each own peak, rel time, interp onto N2 rel grid
def rel(o):
    t,h,i=data[o]; return t-t[i], h
t2,h2=rel("Extrapolated_N2")
for o in orders[1:]:
    tr,hr=rel(o)
    hi=np.interp(t2,tr,hr.real)+1j*np.interp(t2,tr,hr.imag)
    d=h2-hi
    # phasemax global 0-60
    m=(t2>=0)&(t2<=60)
    ov=_trapz(h2[m]*np.conj(hi[m]),x=t2[m]); phi=np.angle(ov)
    dp=h2-hi*np.exp(1j*phi)
    print(f"\n{o} vs N2: phi_deg={np.degrees(phi):.4f}")
    for lo,hi_ in [(-25,0),(0,10),(10,30),(30,60),(60,90),(0,90),(60,120)]:
        mm=(t2>=lo)&(t2<=hi_)
        print(f"  [{lo},{hi_}] rms_sig={np.sqrt(np.mean(np.abs(h2[mm])**2)):.3e} rms_delta_naive={np.sqrt(np.mean(np.abs(d[mm])**2)):.3e} rms_delta_phased={np.sqrt(np.mean(np.abs(dp[mm])**2)):.3e} mean_delta={np.mean(d[mm]):.3e}")
# qnm probe
print("\n--- qnm probe ---")
try:
    import scipy.optimize.nonlin
    if not hasattr(scipy.optimize.nonlin,"NoConvergence"):
        scipy.optimize.nonlin.NoConvergence=scipy.optimize.NoConvergence
    import qnm, time
    print("qnm imported")
    for n in [0,7]:
        st=time.time(); ms=qnm.modes_cache(s=-2,l=2,m=2,n=n); w,_,_=ms(a=0.6920851868170296); print(n,w,"time",time.time()-st)
        st=time.time(); w2,_,_=ms(a=0.70); print("  chi=0.70",w2,"time",time.time()-st)
except Exception as e:
    import traceback; traceback.print_exc()
# PIL probe
print("\n--- PIL probe ---")
try:
    from PIL import Image
    print("PIL ok")
except Exception as e:
    print("PIL err", e)
