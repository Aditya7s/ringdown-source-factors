# 06 · Kubota & Motohashi (2025) — QNM extraction benchmark

**Citation.** K. Kubota & H. Motohashi, "Resonance in black hole
ringdown: Benchmarking quasinormal mode excitation and extraction",
*Phys. Rev. D* **113**, 043053 (2026); arXiv:2509.06411.
Dataset: Zenodo DOI 10.5281/zenodo.18511200 (10.3 GB zip — only the
a=0.700 (2,2) waveform + l=2 QNEF tables are mirrored in `data/`
here, from the authors' GitHub repo).

## What they did

Controlled benchmark waveforms: numerical Teukolsky solutions sourced
by localized delta-function initial data, for which QNM amplitudes
are *given solely by excitation factors*,
Ψ4(t) = Σ_n (−B_n) e^(−iω_n t) + tail, with (ω_n, B_n) from
Motohashi's QNEF dataset (2M=1 units). Because the "true" amplitudes
are known by construction, extraction pipelines can be unit-tested:
if your extractor cannot recover known E here, NR-derived source
factors T = C/E are not trustworthy. They additionally study
resonances near exceptional points: mild (2,2) resonance extraction
<m10% with their iterative method (fundamental + 3 overtones +
mirror fundamental); sharp (3,1) resonances amplify/suppress QNEFs.

## Relation to the thesis

The cleanest possible unit test of the thesis's C = E×T pipeline:
here T is known (delta-source), so recovered C must equal E(×source
normalization). Failure modes exposed here (overfitting, start-time
bias, mirror-mode contamination) are exactly the systematics behind
the thesis's t0-dependent source factors.

## Our reproduction (benchmark_test.py → results/)

- **Prediction:** QNM sum (prograde n=0…7 + retrograde mirrors,
  Motohashi B) vs the a=0.700 Ψ4 waveform: relative L2 error
  **1.1×10⁻³** on [10,210]M and 1.3×10⁻⁴ on [50,250]M (the t<10M
  window is dominated by the initial burst, not QNMs).
- **Extraction (plain LSQ baseline):** fitting window [0,200]M
  recovers prograde amplitudes to 0.0% (n=0), 0.6% (n=1), 4.4% (n=2),
  17% (n=3), degrading to ~98% by n=7 — higher overtones are
  ill-conditioned in a joint fit (they decay before most of the
  window). Kubota & Motohashi's iterative subtraction method does
  better (<10% through n=3 + mirror); our plain-LSQ baseline
  quantifies why their machinery is needed.
- **Cross-check vs stage 1:** Motohashi/Lo B_n (Ψ4 normalization)
  vs our E^(O): ratio B_n/(ω_n²E^(O)_n) varies 0.28→1.43 from n=0…7
  — no constant conversion, because B_n is source-specific
  (E × delta-source factor), not the universal strain E.

## Status: PARTIAL

Done: waveform prediction verified (1e-3); plain-LSQ extraction
baseline quantified; data mirrored locally. Next steps:
(1) implement their iterative subtraction extraction;
(2) extend to the (3,1) resonance spins from the Zenodo set
(selective download — full zip is 10.3 GB);
(3) apply the same extraction to the (2,2) waveform at a=0.692
equivalent parameters for a like-for-like NR comparison.
