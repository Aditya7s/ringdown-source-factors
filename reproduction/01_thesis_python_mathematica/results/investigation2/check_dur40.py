#!/usr/bin/env python
import os, csv, sys
os.environ.setdefault("SXSCONFIGDIR","/home/adi/astroproject/reproduce/.sxs-cache")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# replicate minimal: load nomem via sxs, compute baseline vs dur40 at 50
import numpy as np
from scipy.linalg import lstsq
import sxs
sim=sxs.load("SXS:BBH:0305"); relax=float(sim.metadata.relaxation_time)
h6=sim.h; i22=h6.index(2,2); tabs=np.array(h6.t,float); hraw=np.array(h6.data[:,i22],complex)
ipk=int(np.argmax(np.abs(hraw))); tpk=float(tabs[ipk]); t=tabs-tpk
hnm=np.array(h6.remove_memory(relax).data[:,i22],complex)
rows=list(csv.DictReader(open("/mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/reproduction/01_thesis_python_mathematica/results/tables/qnm_omegas_0305.csv")))
rows.sort(key=lambda r:int(r["n"])); OM=np.array([complex(float(r["omega_total_mass_re"]),float(r["omega_total_mass_im"])) for r in rows])
trapz=getattr(np,"trapezoid",None) or np.trapz
def mm_fit(t0,N,tend):
    m=(t>=t0)&(t<=tend); ts,hs=t[m],hnm[m]
    A=np.exp(-1j*np.outer(ts-t0,OM[:N+1])); C,*_=lstsq(A,hs); mod=A@C
    num=trapz(hs*np.conj(mod),x=ts); n1=np.sqrt(np.real(trapz(hs*np.conj(hs),x=ts))); n2=np.sqrt(np.real(trapz(mod*np.conj(mod),x=ts)))
    return 1-float(np.real(num)/(n1*n2)), ts[0], ts[-1], len(ts)
for t0,tend,label in [(50.0,90.0,"baseline50"),(50.0,90.0,"dur40@50"),(49.59183673469387,89.59183673469387,"scan49.59dur40"),(30.51020408163265,70.51020408163265,"scan30.51dur40")]:
    print(label, mm_fit(t0,7,tend))
print("t points near 49.5-50.1:", t[(t>49.4)&(t<50.2)][:10])
print("t points near 89.5-90.1:", t[(t>89.4)&(t<90.2)][:10])
