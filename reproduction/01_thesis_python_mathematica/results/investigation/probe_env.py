import os, sys, inspect
print(sys.version)
try:
    import sxs, numpy, scipy, h5py
    print("sxs", sxs.__version__, "numpy", numpy.__version__, "scipy", scipy.__version__, "h5py", h5py.__version__)
    print("WaveformModes methods containing memory:", [m for m in dir(sxs.WaveformModes) if 'mem' in m.lower()])
    try:
        print(inspect.signature(sxs.WaveformModes.remove_memory))
        print(inspect.getsource(sxs.WaveformModes.remove_memory)[:4000])
    except Exception as e:
        print("remove_memory introspect fail", repr(e))
except Exception as e:
    print("import fail", repr(e))
print("--- paths ---")
import pathlib
for p in [
 "/home/adi/astroproject/ringdown-review/.venv/bin/python",
 "/home/adi/astroproject/reproduce/.sxs-cache/cache",
 "/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5",
]:
    pp=pathlib.Path(p)
    print(p, pp.exists(), pp.stat().st_size if pp.is_file() else (list(pp.iterdir())[:20] if pp.is_dir() else ""))
