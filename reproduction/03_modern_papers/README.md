# Stage 3 — Modern papers beyond the thesis (Dec 2022 → 2025/26)

Ten priority papers (from `references/modern-papers-research.md`,
18-paper verified catalog), each with `EXPLANATION.md` (what they
did, relation to the thesis, our reproduction steps + results,
status, next steps) and runnable code/results where tractable.

| # | Paper | arXiv | Status | Headline of our test |
|---|---|---|---|---|
| 01 | Lo, Sabani & Cardoso | 2504.00084 | REPRODUCED (cross-val.) | Lo B_Teuk tables vs stage-2 E: ω exact; ratios smooth, n-dependent |
| 02 | Gao et al. | 2502.15921 | PARTIAL | Supported-mode-count diagnostic on stage-1 scan |
| 03 | Cheung et al. | 2310.04489 | PARTIAL | +quadratic (220×220): early-t0 mismatch ×4 better |
| 04 | Giesler et al. | 2411.11269 | PARTIAL | Shared quadratic test (stage 3.3 script) |
| 05 | Oshita & Cardoso | 2407.02563 | REPRODUCED | t_s interpolation: PCHIP ≤0.08% vs Mathematica; linear −1.2% |
| 06 | Kubota & Motohashi | 2509.06411 | PARTIAL | Prediction rel. L2 1.1×10⁻³; plain-LSQ extraction baseline |
| 07 | Pacilio et al. | 2408.05276 | REPRODUCED (2,2,0/1) | postmerger vs stage-1: −0.4% (n=0), definition-matched n=1 ✓ |
| 08 | Magaña Zertuche et al. | 2408.05300 | REPRODUCED | NRSur3dq8_RD: M_f −0.001%, χ_f +0.004%, amps ~2% |
| 09 | LVK GW250114 | 2509.08099 | PARTIAL (scaffold) | Kerr (220/221/440) frequencies at remnant computed |
| 10 | Scheel et al. (SXS v3) | 2505.13378 | REPRODUCED | 3756 headline ✓; thesis "~590" filter = 590 exactly ✓ |

Remaining catalog papers (references/modern-papers-research.md
rows 6, 9–13, 15, 17 + companions) have PDFs in
`references/papers/` and are discussed in the relevant EXPLANATION
files (Nobili precessing in 07; Mitman in 03; BMS/mirror in 02/03
next-steps). Full reproduction of GW250114 detector analysis and
of the surrogates' training pipelines is out of scope here —
statuses above are honest about what was actually rerun.
