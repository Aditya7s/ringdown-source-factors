(* Probe nu branches at a=0.8, n=0 (seeded FindNuSeed jumps to spurious
   half-integer roots; continuation in (a,omega) hit the nu=-1 singularity).
   Try a grid of seeds; report nu, residual, and |E_ZB| (target ZBC Table VI
   |E_220| = 0.28376 at a=0.8) for each distinct root found. *)
AppendTo[$Path, FileNameJoin[{Directory[], "packages"}]];
Needs["KerrWKBFrequenciesNu`", FileNameJoin[{Directory[], "packages", "KerrWKBFrequenciesNu.m"}]];
Needs["KerrLeaverNu`", FileNameJoin[{Directory[], "packages", "KerrLeaverNu.m"}]];
Needs["KerrMSTNu`", FileNameJoin[{Directory[], "packages", "KerrMSTNu.m"}]];

s = -2; l = 2; m = 2; a = 0.8;
om = 0.5860169749088703 - 0.07562955235605943 I;
mylamb[aa_, o_] := Module[{A},
  A = KerrLeaverNu`sAlm[aa, s, l, m, o][[1]];
  A - 2 aa m o + aa^2 o^2];
PhaseCorrectInc[aa_, o_] := Exp[-I (1 - Sqrt[1 - aa^2]) (2 o)/2]/2;
PhaseCorrectRef[aa_, o_] := 2^(-1 - 2 s) Exp[I (1 - Sqrt[1 - aa^2]) (2 o)/2];

lam = mylamb[a, om];
Print["lambda = ", lam];
seeds = Flatten[Table[x + I y, {x, {-3.7, -2.7, -1.7, 1.2, 1.7, 2.2}},
  {y, {-0.9, -0.5, 0.5, 0.9}}], 1];
seen = {};
Do[
  res = KerrMSTNu`FindNuSeed[a, s, m, om, lam, seed];
  nu = res[[1]];
  If[AllTrue[seen, Abs[nu - #] > 0.01 &],
    AppendTo[seen, nu];
    omS = om + 10^-9;
    nuS = KerrMSTNu`FindNuSeed[a, s, m, omS, mylamb[a, omS], nu][[1]];
    binc = KerrMSTNu`Binc[nu, a, s, m, om, lam];
    bref = KerrMSTNu`Bref[nu, a, s, m, om, lam];
    bincS = KerrMSTNu`Binc[nuS, a, s, m, omS, mylamb[a, omS]];
    eZB = bref * PhaseCorrectRef[a, om]/
      (PhaseCorrectInc[a, om] * 2 * om * ((bincS - binc)/10^-9));
    Print["seed=", seed, " -> nu=", nu, " resid=", res[[2]],
      " |EZB|=", Abs[eZB]];];
  , {seed, seeds}];
Print["distinct roots: ", seen];
