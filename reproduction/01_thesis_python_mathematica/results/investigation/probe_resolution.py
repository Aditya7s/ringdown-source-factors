import os, numpy as np
os.environ.setdefault("SXSCONFIGDIR","/home/adi/astroproject/reproduce/.sxs-cache")
import sxs
def load(lev):
    sim=sxs.load(f"SXS:BBH:0305v3.0/Lev{lev}")
    h=sim.h; h22=h.data[:,h.index(2,2)]
    i=np.argmax(np.abs(h22))
    print(f"Lev{lev} peak abs t={h.t[i]:.4f} |h|={abs(h22[i]):.6f} phase_deg={np.degrees(np.angle(h22[i])):.2f} dt_med_rel_peak={np.median(np.diff(h.t[max(0,i-500):i+500])):.4f}")
    print(" around peak idx",i)
    for k in range(i-3,i+4):
        print(f"  {k} t_rel={h.t[k]-h.t[i]:+.3f} |h|={abs(h22[k]):.6f} ph={np.degrees(np.angle(h22[k])):.1f}")
    return h.t-h.t[i], h22, h.t[i]
t6,h6,pk6=load(6)
t5,h5,pk5=load(5)
print("peak diff",pk5-pk6)
def interp(h5,t5,tgrid,shift):
    # evaluate Lev5 at (tgrid-shift): shifting Lev5 waveform by +shift in time
    tt=tgrid-shift
    return np.interp(tt,t5,h5.real)+1j*np.interp(tt,t5,h5.imag)
def trapz(y,x): return np.trapezoid(y,x=x)
def mism(a,b,x):
    num=trapz(a*np.conj(b),x=x); n1=np.sqrt(np.real(trapz(a*np.conj(a),x=x))); n2=np.sqrt(np.real(trapz(b*np.conj(b),x=x)))
    return 1-float(np.real(num)/(n1*n2))
def stats(shift,label):
    h5i=interp(h5,t5,t6,shift)
    for lo,hi in [(-25,0),(0,30),(30,60),(60,90),(90,120)]:
        m=(t6>=lo)&(t6<hi)
        d=h6-h5i
        print(f"{label} shift={shift:+.3f} bin {lo}..{hi} relRMS={np.sqrt(np.mean(np.abs(d[m])**2))/np.sqrt(np.mean(np.abs(h6[m])**2)):.3e} rmsD={np.sqrt(np.mean(np.abs(d[m])**2)):.3e}")
    for t0 in [0,30,60]:
        m=(t6>=t0)&(t6<=90)
        print(f"  {label} shift={shift:+.3f} t0={t0} resMismatch={mism(h6[m],h5i[m],t6[m]):.3e}")
    # also phase-maximised mismatch (abs overlap)
    m=(t6>=0)&(t6<=60); h5i2=interp(h5,t5,t6,shift)
    num=trapz(h6[m]*np.conj(h5i2[m]),x=t6[m]); n1=np.sqrt(np.real(trapz(h6[m]*np.conj(h6[m]),x=t6[m]))); n2=np.sqrt(np.real(trapz(h5i2[m]*np.conj(h5i2[m]),x=t6[m])))
    print(f"  phase-max mismatch[0,60] shift={shift:+.3f}: {1-abs(num)/(n1*n2):.3e}  arg(num)deg={np.degrees(np.angle(num)):.2f}")

stats(0.0,"naive-ownpeak")
# coarse shift scan minimising RMS delta over 0..60
best=None
for shift in np.arange(-2.0,2.0001,0.05):
    h5i=interp(h5,t5,t6,shift); m=(t6>=0)&(t6<=60)
    r=np.sqrt(np.mean(np.abs((h6-h5i)[m])**2))
    if best is None or r<best[1]: best=(shift,r)
print("coarse best shift (Lev5 waveform shifted by +shift in t)",best)
for shift in np.arange(best[0]-0.06,best[0]+0.0601,0.01):
    h5i=interp(h5,t5,t6,shift); m=(t6>=0)&(t6<=60)
    print(f" shift {shift:+.2f} rmsD[0,60]={np.sqrt(np.mean(np.abs((h6-h5i)[m])**2)):.3e}")
stats(round(float(best[0]),2),"coarse-best")
