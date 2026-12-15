#!/usr/bin/env python
import os, sys, json
os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
print(sys.version)
try:
    import numpy, scipy, h5py
    print("numpy", numpy.__version__, "scipy", scipy.__version__, "h5py", h5py.__version__)
except Exception as e:
    print("core import err", e)
try:
    import fitz
    print("pymupdf", fitz.__doc__)
except Exception as e:
    print("fitz err", e)
try:
    import sxs
    print("sxs", sxs.__version__)
except Exception as e:
    print("sxs err", e)

candidates = [
    "/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5",
    r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5",
]
import pathlib
for p in candidates:
    print(p, pathlib.Path(p).exists())

# list v2 dir
base = pathlib.Path("/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer Fellowship/SXS_BBH_0305v2")
if not base.exists():
    base = pathlib.Path(r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer Fellowship\SXS_BBH_0305v2")
print("base exists", base.exists(), base)
if base.exists():
    for root, dirs, files in os.walk(base):
        level = str(root).count(os.sep)
        print(root, dirs[:20], files[:20])
        if level > 8:
            dirs[:] = []

# h5 listing
target = next((pathlib.Path(p) for p in candidates if pathlib.Path(p).exists()), None)
if target:
    import h5py
    with h5py.File(str(target), "r") as f:
        def visit(name, obj):
            if isinstance(obj, h5py.Dataset):
                print("DS", name, obj.shape, obj.dtype)
            else:
                print("GRP", name)
                for k,v in obj.attrs.items():
                    print("  attr", k, v)
        f.visititems(visit)
        print("root attrs", dict(f.attrs))
