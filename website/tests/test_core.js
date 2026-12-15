#!/usr/bin/env node
/* RingdownCore unit tests (pure math, no DOM).
   Run: node tests/test_core.js   (from website/)
   API per INTERFACE_CONTRACT.md: globalThis.RingdownCore with
   overtoneSum(tArray, t0, coeffs, omegas) -> {re, im} arrays (or array-like),
   mismatch(hRe, hIm, mRe, mIm, t) -> number. */
"use strict";
const path = require("path");
const core = require(path.join(__dirname, "..", "js", "core.js"));
const RC = core.RingdownCore || core;
let fails = 0;
function check(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail ? `  [${detail}]` : ""));
  if (!cond) fails++;
}
function asArrays(out) {
  if (Array.isArray(out)) return { re: out.map((z) => z.re), im: out.map((z) => z.im) };
  return { re: Array.from(out.re), im: Array.from(out.im) };
}

check("RingdownCore exported", !!RC && typeof RC.overtoneSum === "function" && typeof RC.mismatch === "function");

// Single mode: C=1, omega=0.5-0.1i, t0=0. At t=0 sum=C=1; at t=1:
// exp(-i*omega*1) = exp(-0.1) * exp(-0.5i) = e^-0.1*(cos0.5 - i sin0.5)
{
  const out = asArrays(RC.overtoneSum([0, 1], 0, [[1, 0]], [[0.5, -0.1]]));
  const e = Math.exp(-0.1);
  check("single mode at t=t0 equals C", Math.abs(out.re[0] - 1) < 1e-12 && Math.abs(out.im[0]) < 1e-12,
    `got ${out.re[0]},${out.im[0]}`);
  check("single mode at t=1 decays/rotates correctly",
    Math.abs(out.re[1] - e * Math.cos(0.5)) < 1e-12 && Math.abs(out.im[1] + e * Math.sin(0.5)) < 1e-12,
    `got ${out.re[1]},${out.im[1]} expected ${e * Math.cos(0.5)},${-e * Math.sin(0.5)}`);
}

// Two modes at t=t0 sum to C0+C1 regardless of omegas
{
  const out = asArrays(RC.overtoneSum([2], 2, [[1, 2], [3, -1]], [[0.5, -0.1], [0.4, -0.3]]));
  check("two-mode sum at t0 = C0+C1", Math.abs(out.re[0] - 4) < 1e-12 && Math.abs(out.im[0] - 1) < 1e-12,
    `got ${out.re[0]},${out.im[0]}`);
}

// Mismatch: identical series -> 0; scaled by 2 -> 0 (normalised); orthogonal -> 1
{
  const t = [0, 1, 2, 3, 4];
  const hRe = [1, 0.5, 0.2, 0.1, 0.05], hIm = [0, 0.1, 0.05, 0.02, 0.01];
  const m0 = RC.mismatch(hRe, hIm, hRe, hIm, t);
  check("mismatch identical = 0", Math.abs(m0) < 1e-12, `got ${m0}`);
  const m2 = RC.mismatch(hRe, hIm, hRe.map((x) => 2 * x), hIm.map((x) => 2 * x), t);
  check("mismatch scale-invariant", Math.abs(m2) < 1e-12, `got ${m2}`);
  const morth = RC.mismatch(hRe, hIm, hIm, hRe, t);
  check("mismatch swapped > 0", morth > 0, `got ${morth}`);
}

console.log(fails === 0 ? "\nALL PASS" : `\n${fails} FAILURES`);
process.exit(fails ? 1 : 0);
