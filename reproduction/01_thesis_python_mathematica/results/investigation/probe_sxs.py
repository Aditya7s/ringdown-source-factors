import os, time, sys
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
import numpy as np
t0=time.time()
import sxs
print("sxs", sxs.__version__, flush=True)
try:
    df=sxs.load("dataframe", tag="3.0.0")
    print("dataframe", df.shape, flush=True)
except Exception as e:
    print("dataframe fail", repr(e), flush=True)
sim=sxs.load("SXS:BBH:0305")
print("sim", sim, sim.location if hasattr(sim,'location') else '', flush=True)
print("metadata relaxation", sim.metadata.relaxation_time, type(sim.metadata.relaxation_time), flush=True)
h=sim.h
print("h t", h.t.shape, h.t[0], h.t[-1], "data", h.data.shape, "index22", h.index(2,2), flush=True)
h22=h.data[:, h.index(2,2)]
ipeak=np.argmax(np.abs(h22)); print("peak", h.t[ipeak], np.abs(h22[ipeak]), h22[ipeak], flush=True)
print("load elapsed", time.time()-t0, flush=True)
t1=time.time()
try:
    hn=h.remove_memory(float(sim.metadata.relaxation_time))
    print("remove_memory ok elapsed", time.time()-t1, type(hn), hn.t.shape, hn.data.shape, flush=True)
    h22n=hn.data[:, hn.index(2,2)]
    d=h22-h22n
    trel=h.t-h.t[ipeak]
    for lo,hi in [(60,90),(90,120),(100,152),(120,152)]:
        m=(trel>=lo)&(trel<hi)
        print(f"bin {lo}-{hi} raw mean {np.mean(h22[m]):.3e} nomem mean {np.mean(h22n[m]):.3e} diff mean {np.mean(d[m]):.3e} raw rms {np.sqrt(np.mean(np.abs(h22[m])**2)):.3e} nomem rms {np.sqrt(np.mean(np.abs(h22n[m])**2)):.3e} diff rms {np.sqrt(np.mean(np.abs(d[m])**2)):.3e}", flush=True)
    np.savez_compressed("/tmp/probe_nomem.npz", t=h.t, h22=h22, h22_nomem=h22n)
except Exception as e:
    import traceback; traceback.print_exc()

# Lev5 attempt
t2=time.time()
try:
    sim5=sxs.load("SXS:BBH:0305v3.0/Lev5")
    print("sim5", sim5, flush=True)
    h5=sim5.h
    print("h5 t", h5.t.shape, h5.t[0], h5.t[-1], h5.data.shape, "elapsed", time.time()-t2, flush=True)
    h225=h5.data[:, h5.index(2,2)]
    ip5=np.argmax(np.abs(h225)); print("peak5", h5.t[ip5], np.abs(h225[ip5]), flush=True)
except Exception as e:
    import traceback; traceback.print_exc()

# v2 file
try:
    import h5py
    p="/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5"
    with h5py.File(p,"r") as f:
        a=f["Extrapolated_N2.dir/Y_l2_m2.dat"][:]
    print("v2", a.shape, a[0,0], a[-1,0], "peak", a[np.argmax(np.abs(a[:,1]+1j*a[:,2])),0], np.max(np.abs(a[:,1]+1j*a[:,2])), flush=True)
except Exception as e:
    import traceback; traceback.print_exc()
