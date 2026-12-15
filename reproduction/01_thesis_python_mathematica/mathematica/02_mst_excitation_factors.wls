(* Stage 1 (Mathematica part) — MST quasinormal excitation factors E_22n.

   Thesis workflow (Sharma thesis Sec. 3.3 + MathematicaNB/ExcitationFactors.nb):
     Python qnm package  ->  omega_22n table        (python/export_qnm_inputs.py)
     Mathematica         ->  sAlm (spheroidal eigenvalue), MST nu (FindNu),
                             Binc/Bref amplitudes, phase corrections,
                             E^(ZB) (thesis Eq. 47), E^(O) (thesis Eq. 48)

   Definitions transcribed from the thesis notebook (ExcitationFactors.nb):
     PhaseCorrectInc[a,omega]  = Exp[-I (1-kappa) eps/2]/2
     PhaseCorrectRef[a,s,omega]= 2^(-1-2s) Exp[I (1-kappa) eps/2]
     ExcitationFactorZB = Bref * PhaseRef / (PhaseInc * 2 * omega * dBinc/domega)
     ExcitationFactorO  = ExcitationFactorZB / (Exp[2 I omega aVals[a]] (2 omega)^2)
   with eps = 2 omega, kappa = Sqrt[1-a^2], dBinc by real finite difference
   (thesis ShiftValue = 10^-9; we also record 10^-6 as a convergence check),
   aVals = Interpolation of Oshita (2021) Table VI t_s(a) values.

   omega inputs: data/qnm_inputs.csv (qnm package, M=1 units).
   nu seeds:     data/nu_seeds.csv (nearest-spin rows of thesis NuValues.csv).

   Run (from this directory) — pin the activated 14.3 kernel explicitly;
   bare `wolframscript` defaults to the most recent Wolfram install, which
   is the unactivated 15.0 on this machine and exits with a license error:
     wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file 02_mst_excitation_factors.wls
   Optional single-mode smoke test: set env MST_ONLY=1 (first CSV row only).
   Output: results/excitation_factors_mathematica.csv
*)

AppendTo[$Path, FileNameJoin[{Directory[], "packages"}]];
Needs["KerrWKBFrequenciesNu`", FileNameJoin[{Directory[], "packages", "KerrWKBFrequenciesNu.m"}]];
Needs["KerrLeaverNu`", FileNameJoin[{Directory[], "packages", "KerrLeaverNu.m"}]];
Needs["KerrMSTNu`", FileNameJoin[{Directory[], "packages", "KerrMSTNu.m"}]];

s = -2; l = 2; m = 2;
ShiftValue = 10^-9;
dataDir = FileNameJoin[{Directory[], "data"}];
resDir = FileNameJoin[{Directory[], "results"}];
If[!DirectoryQ[resDir], CreateDirectory[resDir]];

PhaseCorrectInc[a_, omega_] := Module[{eps, kappa},
  eps = 2 omega; kappa = Sqrt[1 - a^2];
  Exp[-I (1 - kappa) eps/2]/2];

PhaseCorrectRef[a_, s_, omega_] := Module[{eps, kappa},
  eps = 2 omega; kappa = Sqrt[1 - a^2];
  2^(-1 - 2 s) Exp[I (1 - kappa) eps/2]];

aVals = Interpolation[{{0.3, 0.146100}, {0.4, 0.262800}, {0.5, 0.424605},
  {0.6, 0.649046}, {0.7, 0.962042}, {0.8, 1.424616}, {0.9, 2.227500},
  {0.99, 4.778240}}];

mylamb[a_, om_] := Module[{A},
  A = KerrLeaverNu`sAlm[a, s, l, m, om][[1]];
  A - 2 a m om + a^2 om^2];  (* KerrLeaverNu`LambdaTeuk definition *)

derivAin[AinShifted_, Ain_] := (AinShifted - Ain)/ShiftValue;

ExcitationFactorZB[a_, om_, omShift_, nu_, nuShift_] := Module[
  {lam, lamShift, BInc, BRef, BIncShift, PhaseInc, PhaseRef},
  lam = mylamb[a, om];
  lamShift = mylamb[a, omShift];
  BInc = KerrMSTNu`Binc[nu, a, s, m, om, lam];
  BRef = KerrMSTNu`Bref[nu, a, s, m, om, lam];
  BIncShift = KerrMSTNu`Binc[nuShift, a, s, m, omShift, lamShift];
  PhaseInc = PhaseCorrectInc[a, om];
  PhaseRef = PhaseCorrectRef[a, s, om];
  BRef * (PhaseRef/(PhaseInc * 2 * om * derivAin[BIncShift, BInc]))];

rows = Import[FileNameJoin[{dataDir, "qnm_inputs.csv"}], "CSV"][[2 ;;]];
nurows = Import[FileNameJoin[{dataDir, "nu_seeds.csv"}], "CSV"][[2 ;;]];
nuSeedOf[a_, n_] := Module[{hit},
  hit = Select[nurows, Abs[#[[1]] - a] < 10^-12 && #[[2]] == n &];
  {First[hit][[5]], First[hit][[3]] + I First[hit][[4]]}];

seedOmegaRows = Import[FileNameJoin[{dataDir, "omega_seedspins.csv"}], "CSV"][[2 ;;]];
omegaSeedOf[a0_, n_] := Module[{hit},
  hit = Select[seedOmegaRows, Abs[#[[1]] - a0] < 10^-9 && #[[2]] == n &];
  First[hit][[3]] + I First[hit][[4]]];

(* Newton from a distant seed can jump to a spurious nu branch (observed at
   a=0.8 seeded from a=0.7497: nu -> -1.5, -0.5 half-integers, E ~ 0).
   Fallback: continuation in (a, omega) from the seed point to the target,
   seeding each step from the previous nu (thesis NuLineFinder strategy). *)
(* Spurious FindNuSeed roots sit exactly at integers/half-integers with
   Im(nu) ~ 0 (poles of the CF coefficients); the physical branch does not. *)
spuriousNu[nu_] := Abs[Im[nu]] < 0.01 &&
  Abs[Re[nu] - Round[2 Re[nu]]/2] < 0.01;

findNuContinuation[a_, om_, a0_, n_] := Module[{steps = 25, nuC, k, aS, omS, om0},
  nuC = nuSeedOf[a, n][[2]];
  om0 = omegaSeedOf[a0, n];
  For[k = 1, k <= steps, k++,
    aS = a0 + (a - a0) k/steps;
    omS = om0 + (om - om0) k/steps;
    nuC = KerrMSTNu`FindNuSeed[aS, s, m, omS, mylamb[aS, omS], nuC][[1]];];
  nuC];

only = Environment["MST_ONLY"];
selRows = If[only =!= $Failed && only =!= "", Take[rows, 1], rows];

out = {"a", "n", "omega_re", "omega_im", "nu_re", "nu_im", "nu_resid", "nu_method",
  "EZB_re", "EZB_im", "abs_EZB", "EO_re", "EO_im", "abs_EO", "arg_EO",
  "EZB_h1e-6_re", "EZB_h1e-6_im"};
hdr = out;

calcRow[r_] := Module[{a, n, om, seedInfo, nuSeed, nuRes, nu, omS, nuSRes, nuS, om6, nuS6,
    eZB, eO, eZB6, lam, lamS, nuC, method = "seed"},
  {a, n} = {r[[1]], r[[2]]};
  om = r[[3]] + I r[[4]];
  seedInfo = nuSeedOf[a, n];
  nuSeed = seedInfo[[2]];
  lam = mylamb[a, om];
  nuRes = KerrMSTNu`FindNuSeed[a, s, m, om, lam, nuSeed];
  nu = nuRes[[1]];
  If[Abs[nu - nuSeed] > 0.75 || spuriousNu[nu],
    Print["  [branch jump/spurious nu=", nu,
      " -> continuation from a=", seedInfo[[1]], "]"];
    nuC = findNuContinuation[a, om, seedInfo[[1]], n];
    If[!spuriousNu[nuC],
      nu = nuC; method = "continuation";,
      (* last resort (a=0.8,n=0): seed the CF-invariant counterpart -nu-1;
         verified by probe script 03 to land on the physical branch *)
      nuRes = KerrMSTNu`FindNuSeed[a, s, m, om, lam, -nuSeed - 1];
      nu = nuRes[[1]]; method = "counterpart-seed";];
    (* refresh residual at the accepted nu (seeded at the root: no-op move) *)
    nuRes = KerrMSTNu`FindNuSeed[a, s, m, om, lam, nu];
    nu = nuRes[[1]];];
  omS = om + ShiftValue;
  nuSRes = KerrMSTNu`FindNuSeed[a, s, m, omS, mylamb[a, omS], nu];
  nuS = nuSRes[[1]];
  eZB = ExcitationFactorZB[a, om, omS, nu, nuS];
  eO = eZB/(Exp[2 I om aVals[a]] * (2 om)^2);
  om6 = om + 10^-6;
  nuS6 = KerrMSTNu`FindNuSeed[a, s, m, om6, mylamb[a, om6], nu][[1]];
  ShiftValue = 10^-6;
  eZB6 = ExcitationFactorZB[a, om, om6, nu, nuS6];
  ShiftValue = 10^-9;
  Print["a=", a, " n=", n, " omega=", om, " nu=", nu,
    " nuResid=", nuRes[[2]], " |EZB|=", Abs[eZB], " |EO|=", Abs[eO]];
  {a, n, Re[om], Im[om], Re[nu], Im[nu], nuRes[[2]], method, Re[eZB], Im[eZB],
   Abs[eZB], Re[eO], Im[eO], Abs[eO], Arg[eO], Re[eZB6], Im[eZB6]}];

resultRows = calcRow /@ selRows;
Export[FileNameJoin[{resDir, "excitation_factors_mathematica.csv"}],
  Prepend[resultRows, hdr], "CSV"];
Print["Wrote ", Length[resultRows], " rows."];
