import os, numpy as np
os.environ.setdefault("SXSCONFIGDIR","/home/adi/astroproject/reproduce/.sxs-cache")
import sxs
def load(lev):
    sim=sxs.load(f"SXS:BBH:0305v3.0/Lev{lev}")
    h=sim.h; h22=h.data[:,h.index(2,2)]; i=np.argmax(np.abs(h22))
    return h.t-h.t[i], h22
t6,h6=load(6); t5,h5=load(5)
h5i=np.interp(t6,t5,h5.real)+1j*np.interp(t6,t5,h5.imag)
def tz(y,x): return np.trapezoid(y,x=x)
def mism(a,b,x,phasemax=False):
    num=tz(a*np.conj(b),x=x); n1=np.sqrt(np.real(tz(a*np.conj(a),x=x))); n2=np.sqrt(np.real(tz(b*np.conj(b),x=x)))
    return 1-(abs(num) if phasemax else float(np.real(num)))/(n1*n2)
m=(t6>=0)&(t6<=60)
O=tz(h6[m]*np.conj(h5i[m]),x=t6[m]); phi=np.angle(O)
print(f"global phase phi deg={np.degrees(phi):.3f}  (rotate Lev5 by exp(i phi))")
h5p=h5i*np.exp(1j*phi)
for lo,hi in [(-25,0),(0,10),(10,30),(30,60),(60,90),(90,120),(120,152)]:
    mm=(t6>=lo)&(t6<hi)
    for lab,hh in [("naive",h5i),("phaseal",h5p)]:
        d=h6-hh
        print(f"bin {lo}..{hi} {lab:9s} rmsD={np.sqrt(np.mean(np.abs(d[mm])**2)):.3e} rel={np.sqrt(np.mean(np.abs(d[mm])**2))/np.sqrt(np.mean(np.abs(h6[mm])**2)):.3e} rmsH={np.sqrt(np.mean(np.abs(h6[mm])**2)):.3e}")
    print()
for t0 in [-25,-10,0,10,20,30,40,50,60]:
    mm=(t6>=t0)&(t6<=90)
    print(f"t0={t0:+.0f} naive={mism(h6[mm],h5i[mm],t6[mm]):.3e} phasemax={mism(h6[mm],h5i[mm],t6[mm],True):.3e} phaseal-global={mism(h6[mm],h5p[mm],t6[mm]):.3e}")
