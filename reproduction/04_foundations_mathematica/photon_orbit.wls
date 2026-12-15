(* ::Package:: *)

(* ============================================================================
   photon_orbit.wls
   Kerr prograde equatorial geodesic radii vs spin (M = 1):
   horizon r+, prograde photon orbit r_ph, prograde ISCO r_isco,
   and critical impact parameter b_crit = L_z/E of the photon orbit.

   Source of truth for website/data/photon_orbit.json
   (schema: website/TABS_CONTRACT.md).

   RUN (Mathematica 14.3; bare `wolframscript` may resolve to an
   UNactivated 15.0 install on this machine, so pin the 14.3 kernel).
   Run from this script's directory:

     wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file photon_orbit.wls

   Output: ../../website/data/photon_orbit.json relative to this folder
   (resolved from the script location, see "Output path" below).

   PHYSICS (M = 1, prograde equatorial, a in [0, 0.99])
   -----------------------------------------------------
   Horizon:
     r+ = 1 + Sqrt[1 - a^2]

   Prograde photon orbit (Bardeen 1972):
     r_ph = 2 * (1 + Cos[(2/3) ArcCos[-a]])
     i.e. r_ph = 2M {1 + cos[(2/3) arccos(-a/M)]} with M = 1.

   Prograde ISCO (Bardeen, Press & Teukolsky 1972):
     Z1 = 1 + (1 - a^2)^(1/3) * ((1 + a)^(1/3) + (1 - a)^(1/3))
     Z2 = Sqrt[3 a^2 + Z1^2]
     r_isco = 3 + Z2 - Sqrt[(3 - Z1)(3 + Z1 + 2 Z2)]
     (minus signs: prograde. All cube roots here have positive bases
     for a in [0, 0.99], so the real rational powers are unambiguous.)

   Critical impact parameter b_crit:
     PRIMARY method in this script is numerical and auditable. For an
     equatorial (Carter Q = 0) null geodesic with b = L_z/E, the radial
     potential (per E^2) is
       R(r) = (r^2 + a^2 - a b)^2 - Delta (b - a)^2,
       Delta = r^2 - 2 r + a^2                       (M = 1)
     A circular photon orbit is a double root of R:  R(r) = 0 and
     dR/dr = 0 at the same r. `solvePhoton` below solves exactly that
     2x2 system with FindRoot for (r, b) at each a, tracking the
     prograde branch by continuation (the solution at a - 0.01 seeds
     the solve at a; a = 0 is seeded with r = 3, b = 3 Sqrt[3]).
     This also independently cross-checks the Bardeen r_ph above.

     CROSS-CHECK (analytic): eliminating b between R = 0 and R' = 0
     gives, with S := r^2 + a^2 - a b,
       R' = 0  =>  4 r S = (2 r - 2)(b - a)^2,  R = 0 => S^2 = Delta (b-a)^2
       => S = 2 r Delta/(r - 1)   (S = 0 would be a spurious branch)
       => b = xi(r,a) := -(r^3 - 3 r^2 + a^2 r + a^2) / (a (r - 1))   (a > 0)
     (the standard spherical-photon-orbit xi of Teo 2003 / Claudel et
     al.; the script verifies this identity symbolically and compares
     b_critTeo[a] = xi(r_ph(a), a) against the numeric solve at every
     a > 0). At a = 0 the xi formula is 0/0; its limit along
     r_ph(a) is b_c = 3 Sqrt[3] (Schwarzschild), used only for a = 0.
     The remaining equatorial condition (Carter eta = Q/E^2 = 0) is
       r (r - 3)^2 - 4 a^2 = 0,
     which the Bardeen r_ph satisfies; the script prints its max
     residual over the grid as a further check.

     NOTE on a formula NOT used: b = r_ph Sqrt[r_ph/(r_ph - 3 + 2a/Sqrt[r_ph])]
     was tested and rejected -- at a = 0 its denominator is
     r_ph - 3 = 0 (r_ph = 3), so it diverges instead of giving
     b_c = 3 Sqrt[3] = 5.196152422706632... The R = R' = 0 derivation
     above passes a = 0, a = 0.692085186817 and a -> 1 (b_c -> 2).

   The exported r_ph_pro is the Bardeen expression; the exported
   b_crit is the numeric R = R' = 0 solution (analytic xi is only a
   cross-check / fallback seed; any fallback use is counted and
   printed). If any acceptance check fails, the script prints FAIL
   and exits nonzero instead of writing bad data.
   ============================================================================ *)

ClearAll["Global`*"];

Print["======================================================================"];
Print["photon_orbit.wls -- Kerr prograde photon orbit / ISCO / b_crit (M=1)"];
Print["Kernel: ", $Version];
Print["Script: ", $InputFileName];

(* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- *)

assertTrue[cond_, label_] := Module[{},
  If[TrueQ[cond],
    Print["PASS: ", label],
    Print["FAIL: ", label];
    Exit[1]
  ]
];

(* Returns a STRING: in wolframscript text output a bare precision-tracked
   number prints with a "`15." suffix and untruncated digits, whereas
   ToString[N[x, 15]] prints a clean 15-significant-digit decimal. *)
num15[x_] := ToString[N[x, 15]];

(* --------------------------------------------------------------------------
   Definitions (M = 1)
   -------------------------------------------------------------------------- *)

(* Horizon radius *)
rPlus[a_] := 1 + Sqrt[1 - a^2];

(* Prograde photon orbit, Bardeen 1972 *)
rPhPro[a_] := 2*(1 + Cos[(2/3)*ArcCos[-a]]);

(* Prograde ISCO, Bardeen-Press-Teukolsky 1972 *)
z1[a_] := 1 + (1 - a^2)^(1/3)*((1 + a)^(1/3) + (1 - a)^(1/3));
z2[a_] := Sqrt[3*a^2 + z1[a]^2];
rIscoPro[a_] := 3 + z2[a] - Sqrt[(3 - z1[a])*(3 + z1[a] + 2*z2[a])];

(* Radial potential R(r) (per E^2), equatorial Q = 0, and its r-derivative.
   R'(r) = 4 r (r^2 + a^2 - a b) - (2 r - 2)(b - a)^2  (verified
   symbolically below). *)
radialR[r_, b_, a_] := (r^2 + a^2 - a*b)^2 - (r^2 - 2*r + a^2)*(b - a)^2;
radialRp[r_, b_, a_] := 4*r*(r^2 + a^2 - a*b) - (2*r - 2)*(b - a)^2;

(* Analytic spherical-photon-orbit xi(r,a) = b_c at radius r (a > 0 only).
   See header for the elimination derivation. *)
xiTeo[r_, a_] := -(r^3 - 3*r^2 + a^2*r + a^2)/(a*(r - 1));

(* Analytic b_c at the Bardeen photon orbit; a = 0 by Schwarzschild limit. *)
bCritTeo[a_] := If[a == 0, 3*Sqrt[3], xiTeo[rPhPro[a], a]];

(* Equatorial (eta = Q/E^2 = 0) condition for a spherical photon orbit:
   r (r - 3)^2 - 4 a^2 = 0. *)
etaZeroResidual[a_] := rPhPro[a]*(rPhPro[a] - 3)^2 - 4*a^2;

(* --------------------------------------------------------------------------
   Symbolic checks
   -------------------------------------------------------------------------- *)

Print["----------------------------------------------------------------------"];
Print["Symbolic checks"];

derivCheck = Simplify[
  D[(rr^2 + aa^2 - aa*bb)^2 - (rr^2 - 2*rr + aa^2)*(bb - aa)^2, rr]
  - (4*rr*(rr^2 + aa^2 - aa*bb) - (2*rr - 2)*(bb - aa)^2)];
Print["  dR/dr - radialRp  = ", derivCheck];
assertTrue[derivCheck === 0, "radialRp is the exact r-derivative of radialR"];

xiCheck = Together[
  xiTeo[rr, aa]
  - ((rr^2 + aa^2) - 2*rr*(rr^2 - 2*rr + aa^2)/(rr - 1))/aa];
Print["  xiTeo - ((r^2+a^2) - 2 r Delta/(r-1))/a  (Together) = ", xiCheck];
assertTrue[xiCheck === 0, "xiTeo matches the R=R'=0 elimination b = (r^2+a^2 - 2 r Delta/(r-1))/a"];

(* --------------------------------------------------------------------------
   Numeric double-root solver: R(r,b) = 0 and R'(r,b) = 0 for (r, b)
   -------------------------------------------------------------------------- *)

solvePhoton[a_, rSeed_, bSeed_] := Module[{r, b, sol, rSol, bSol},
  sol = Quiet[Check[
    FindRoot[{radialR[r, b, a] == 0, radialRp[r, b, a] == 0},
      {{r, N[rSeed, 30]}, {b, N[bSeed, 30]}},
      WorkingPrecision -> 30, AccuracyGoal -> 20, PrecisionGoal -> 20,
      MaxIterations -> 100],
    $Failed]];
  If[sol === $Failed || sol === Null,
    $Failed,
    rSol = r /. sol;
    bSol = b /. sol;
    <|"r" -> rSol, "b" -> bSol,
     "R" -> radialR[rSol, bSol, a],
     "Rp" -> radialRp[rSol, bSol, a]|>
  ]
];

(* A solve is accepted only if residuals vanish and it lands on the
   prograde photon branch (Bardeen r_ph and analytic xi, where defined). *)
photonAcceptedQ[a_, sol_] :=
  sol =!= $Failed && sol =!= Null &&
  Abs[sol["R"]] < 10^-12 && Abs[sol["Rp"]] < 10^-12 &&
  Abs[sol["r"] - rPhPro[a]] < 10^-10 &&
  Abs[sol["b"] - bCritTeo[a]] < 10^-10 &&
  sol["r"] > rPlus[a];

(* --------------------------------------------------------------------------
   Grid: a = 0, 0.01, ..., 0.99  (100 values, exact rationals -> 30 digits)
   Continuation seeding: previous a's solution seeds the next a.
   -------------------------------------------------------------------------- *)

Print["----------------------------------------------------------------------"];
Print["Grid solve: a = 0.00, 0.01, ..., 0.99 (100 points), continuation seeding"];

aGrid = Table[N[i/100, 30], {i, 0, 99}];

results = {};
fallbackCount = 0;
prevR = N[3, 30];
prevB = N[3*Sqrt[3], 30];

Do[
  a = N[i/100, 30];
  sol = solvePhoton[a, prevR, prevB];
  usedFallback = False;
  If[!photonAcceptedQ[a, sol],
    (* Fallback: reseed with Bardeen r_ph and analytic xi (a=0: 3 Sqrt[3]). *)
    sol = solvePhoton[a, rPhPro[a], bCritTeo[a]];
    usedFallback = True;
    fallbackCount = fallbackCount + 1;
    Print["  NOTE: continuation seed not accepted at a = ", num15[a],
      "; reseeded from Bardeen/Teo (fallback #", fallbackCount, ")"]
  ];
  If[!photonAcceptedQ[a, sol],
    Print["FAIL: no accepted prograde solve at a = ", num15[a]];
    Exit[1]];
  prevR = sol["r"];
  prevB = sol["b"];
  AppendTo[results, <|
    "i" -> i,
    "a" -> a,
    "r_plus" -> rPlus[a],
    "r_ph_bardeen" -> rPhPro[a],
    "r_ph_num" -> sol["r"],
    "r_isco_pro" -> rIscoPro[a],
    "b_crit_num" -> sol["b"],
    "b_crit_teo" -> bCritTeo[a],
    "eta_zero_residual" -> etaZeroResidual[a],
    "R_residual" -> sol["R"],
    "Rp_residual" -> sol["Rp"],
    "fallback" -> usedFallback
  |>],
  {i, 0, 99}
];

Print["Grid solve finished. Fallback reseeds used: ", fallbackCount, " of 100"];
assertTrue[Length[results] === 100, "results has 100 rows"];

(* Max deviations / residuals over the grid (audit numbers for README) *)
maxDr = Max[Map[Abs[#["r_ph_num"] - #["r_ph_bardeen"]] &, results]];
maxDb = Max[Map[Abs[#["b_crit_num"] - #["b_crit_teo"]] &, results]];
maxDR = Max[Map[Abs[#["R_residual"]] &, results]];
maxDRp = Max[Map[Abs[#["Rp_residual"]] &, results]];
maxEta = Max[Map[Abs[#["eta_zero_residual"]] &, results]];
(* The maxima themselves are ~1e-27 or exactly 0 at 30-digit working
   precision (they print in wolframscript as e.g. 0``27); the honest,
   readable audit statement is the asserted bound below. *)
Print["Max |r_ph(num R=R'=0) - r_ph(Bardeen)| : asserted < 1e-10 below"];
Print["Max |b_crit(num) - b_crit(Teo xi)|     : asserted < 1e-10 below"];
Print["Max |R| and |R'| residuals             : asserted < 1e-12 below"];
Print["Max |r_ph (r_ph-3)^2 - 4 a^2| (eta=0)  : asserted < 1e-10 below"];
assertTrue[maxDr < 10^-10, "numeric photon radius agrees with Bardeen on whole grid (<1e-10)"];
assertTrue[maxDb < 10^-10, "numeric b_crit agrees with analytic xi on whole grid (<1e-10)"];
assertTrue[maxDR < 10^-12 && maxDRp < 10^-12, "R and Rp residuals < 1e-12 on whole grid"];
assertTrue[maxEta < 10^-10, "Bardeen r_ph satisfies eta=0 condition r(r-3)^2=4a^2 on whole grid (<1e-10)"];

(* Ordering sanity on the whole grid: r+ < r_ph < r_isco, b_crit decreasing *)
assertTrue[AllTrue[results, #["r_plus"] < #["r_ph_bardeen"] < #["r_isco_pro"] &],
  "r_plus < r_ph_pro < r_isco_pro at every grid point"];
bGridCheck = Map[#["b_crit_num"] &, results];
assertTrue[AllTrue[Partition[bGridCheck, 2, 1], #[[1]] > #[[2]] &],
  "b_crit strictly decreasing in a over the grid"];

(* --------------------------------------------------------------------------
   Output path: <project-root>/website/data/photon_orbit.json
   Candidate roots are tried in order; the first containing
   website/data/ wins. This makes the script work both when run from
   its own directory with a bare filename and with an absolute -file path.
   -------------------------------------------------------------------------- *)

Print["----------------------------------------------------------------------"];
Print["Output path resolution"];

candidateRoots = {};
If[$InputFileName =!= "",
  AppendTo[candidateRoots,
    DirectoryName[DirectoryName[DirectoryName[$InputFileName]]]]];
AppendTo[candidateRoots, DirectoryName[DirectoryName[Directory[]]]];
AppendTo[candidateRoots, Directory[]];
candidateRoots = DeleteDuplicates[
  Select[candidateRoots, StringQ[#] && # =!= "" &]];
projectRoot = First[
  Select[candidateRoots, DirectoryQ[FileNameJoin[{#, "website", "data"}]] &],
  $Failed];
If[projectRoot === $Failed,
  Print["FAIL: could not locate project root containing website/data/"];
  Print["  candidates tried: ", candidateRoots];
  Exit[1]];
outputPath = FileNameJoin[{projectRoot, "website", "data", "photon_orbit.json"}];
Print["  project root : ", projectRoot];
Print["  output file  : ", outputPath];

(* --------------------------------------------------------------------------
   Export JSON in the exact TABS_CONTRACT.md schema:
   {"a": [...], "r_plus": [...], "r_ph_pro": [...],
    "r_isco_pro": [...], "b_crit": [...]}   each of length 100.
   r_ph_pro = Bardeen formula; b_crit = numeric R=R'=0 solution.
   -------------------------------------------------------------------------- *)

exportAssoc = <|
  "a" -> Map[#["a"] &, results],
  "r_plus" -> Map[#["r_plus"] &, results],
  "r_ph_pro" -> Map[#["r_ph_bardeen"] &, results],
  "r_isco_pro" -> Map[#["r_isco_pro"] &, results],
  "b_crit" -> Map[#["b_crit_num"] &, results]
|>;

Export[outputPath, exportAssoc, "JSON"];
Print["Exported ", outputPath];

(* Re-import and verify the file on disk has exactly the contract schema *)
imported = Import[outputPath, "JSON"];
expectedKeys = Sort[{"a", "r_plus", "r_ph_pro", "r_isco_pro", "b_crit"}];
Print["  imported keys: ", Sort[Keys[imported]]];
assertTrue[Sort[Keys[imported]] === expectedKeys,
  "JSON keys are exactly a, r_plus, r_ph_pro, r_isco_pro, b_crit"];
Do[
  assertTrue[Length[Lookup[imported, k]] === 100,
    "JSON array " <> k <> " has length 100"],
  {k, expectedKeys}];

(* --------------------------------------------------------------------------
   Sanity checks (printed; also tabulated in README.md)
   -------------------------------------------------------------------------- *)

Print["----------------------------------------------------------------------"];
Print["Sanity check 1: a = 0 (Schwarzschild limits), exact expectations"];
row0 = results[[1]];
Print["  a        = ", num15[row0["a"]], "   (expected 0)"];
Print["  r_plus   = ", num15[row0["r_plus"]], "   (expected 2)"];
Print["  r_ph_pro = ", num15[row0["r_ph_bardeen"]], "   (expected 3)"];
Print["  r_isco   = ", num15[row0["r_isco_pro"]], "   (expected 6)"];
Print["  b_crit   = ", num15[row0["b_crit_num"]], "   (expected 3 Sqrt[3] = ", num15[3*Sqrt[3]], ")"];
assertTrue[Abs[row0["r_plus"] - 2] < 10^-12, "a=0: r_plus = 2"];
assertTrue[Abs[row0["r_ph_bardeen"] - 3] < 10^-12, "a=0: r_ph = 3"];
assertTrue[Abs[row0["r_isco_pro"] - 6] < 10^-12, "a=0: r_isco = 6"];
assertTrue[Abs[row0["b_crit_num"] - 3*Sqrt[3]] < 10^-12, "a=0: b_crit = 3 Sqrt[3] = 5.196152422706632..."];
(* same checks against the exported JSON values *)
assertTrue[Abs[Lookup[imported, "b_crit"][[1]] - 3*Sqrt[3]] < 10^-12,
  "exported JSON: b_crit[1] = 3 Sqrt[3]"];

Print["----------------------------------------------------------------------"];
Print["Sanity check 2: a = 0.692085186817 (project spin; NOT on the 0.01 grid)"];
Print["  (expected from project Teukolsky figure, rounded: r_plus ~ 1.722, r_ph ~ 2.028, r_isco ~ 3.43)"];
aStar = N[692085186817/10^12, 30];
(* seed from the neighbouring grid point a = 0.69 (i = 69 -> results[[70]]),
   keeping the solve on the continuation branch *)
seedRow = results[[70]];
assertTrue[Abs[seedRow["a"] - N[69/100, 30]] < 10^-25,
  "aStar seed row is the a = 0.69 grid point"];
solStar = solvePhoton[aStar, seedRow["r_ph_num"], seedRow["b_crit_num"]];
assertTrue[photonAcceptedQ[aStar, solStar],
  "a=0.692085186817: R=R'=0 solve accepted on prograde branch"];
rPlusStar = rPlus[aStar];
rPhStar = rPhPro[aStar];
rIscoStar = rIscoPro[aStar];
Print["  a        = ", num15[aStar]];
Print["  r_plus   = ", num15[rPlusStar], "   (figure 1.722, diff ", num15[rPlusStar - 1.722], ")"];
Print["  r_ph     = ", num15[rPhStar], "   (figure 2.028, diff ", num15[rPhStar - 2.028], "; numeric R=R'=0 r = ", num15[solStar["r"]], ")"];
Print["  r_isco   = ", num15[rIscoStar], "   (figure 3.43, diff ", num15[rIscoStar - 3.43], ")"];
Print["  b_crit   = ", num15[solStar["b"]], "   (numeric; Teo xi = ", num15[bCritTeo[aStar]], ")"];
(* figure values are rounded (2-3 dp), so a 5e-3 tolerance is the honest check *)
assertTrue[Abs[rPlusStar - 1.722] < 5*10^-3, "a=0.692085186817: r_plus ~ 1.722 (rounded figure value)"];
assertTrue[Abs[rPhStar - 2.028] < 5*10^-3, "a=0.692085186817: r_ph ~ 2.028 (rounded figure value)"];
assertTrue[Abs[rIscoStar - 3.43] < 5*10^-3, "a=0.692085186817: r_isco ~ 3.43 (rounded figure value)"];

Print["----------------------------------------------------------------------"];
Print["Sanity check 3: a = 0.99 (last grid point) and a -> 1 trend (not exported)"];
row99 = results[[100]];
Print["  a = 0.99: r_plus   = ", num15[row99["r_plus"]]];
Print["  a = 0.99: r_ph_pro = ", num15[row99["r_ph_bardeen"]]];
Print["  a = 0.99: r_isco   = ", num15[row99["r_isco_pro"]]];
Print["  a = 0.99: b_crit   = ", num15[row99["b_crit_num"]]];
aTrend = N[999/1000, 30];
Print["  trend a = 0.999 (formulas only): r_ph = ", num15[rPhPro[aTrend]],
  ", b_crit(Teo) = ", num15[bCritTeo[aTrend]],
  "  -- heading to r_ph -> 1, b_crit -> 2 as a -> 1-"];

Print["----------------------------------------------------------------------"];
Print["Sample rows (every 0.10 plus a = 0.99): a, r_plus, r_ph_pro, r_isco_pro, b_crit"];
Do[
  If[Mod[row["i"], 10] === 0 || row["i"] === 99,
    Print["  a=", num15[row["a"]],
      "  r_plus=", num15[row["r_plus"]],
      "  r_ph_pro=", num15[row["r_ph_bardeen"]],
      "  r_isco_pro=", num15[row["r_isco_pro"]],
      "  b_crit=", num15[row["b_crit_num"]]]],
  {row, results}];

Print["======================================================================"];
Print["DONE. Wrote ", outputPath];
Print["All acceptance checks passed."];
