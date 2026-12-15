/*
 * RingdownCore — pure ringdown maths for the black-hole ringdown website.
 *
 * No DOM, no network, no dependencies. Works in the browser as
 * `globalThis.RingdownCore` and in Node via `module.exports` (same object),
 * so it can be unit-tested headlessly, e.g.:
 *
 *   const { overtoneSum, mismatch } = require('./core.js');
 *   const s = overtoneSum([0], 0, [[0.3, -0.4]], [[0.55, -0.085]]);
 *   // s.re[0] === 0.3, s.im[0] === -0.4  (single mode at t = t0 gives C0)
 *   mismatch([1, 0], [0, 0], [1, 0], [0, 0], [0, 1]); // === 0 (identical)
 *
 * Conventions (thesis Eqs. 20-22, stage-1 pipeline):
 *   complex numbers are [re, im] pairs (objects {re, im} are also accepted);
 *   h_N(t) = sum_n C_n * exp(-i * omega_n * (t - t0)), omega in 1/M units,
 *   Im(omega) < 0 for damped modes;
 *   mismatch = 1 - Re<h_NR, h_model> / (|h_NR| * |h_model|)
 *   with <a, b> = integral a * conj(b) dt by the trapezoid rule.
 */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------- helpers */

  // Normalise one complex value given as [re, im] or {re, im} (or a plain
  // number, read as purely real) to a fresh {re, im} object of numbers.
  function toComplex(v) {
    if (typeof v === 'number') return { re: v, im: 0 };
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      return { re: Number(v[0]) || 0, im: Number(v[1]) || 0 };
    }
    if (v && typeof v === 'object') {
      return { re: Number(v.re) || 0, im: Number(v.im) || 0 };
    }
    throw new TypeError('RingdownCore: expected a complex value as [re, im] or {re, im}');
  }

  function isNumericArray(v) {
    return (Array.isArray(v) || ArrayBuffer.isView(v)) &&
      (v.length === 0 || typeof v[0] === 'number');
  }

  // Normalise a whole complex series to parallel Float64Arrays {re, im}.
  // Accepts: {re, im} (two numeric arrays), an array of {re, im} objects,
  // an array of [re, im] pairs, or a plain numeric array (imaginary part 0).
  function toSeries(v, name) {
    if (v && typeof v === 'object' && !Array.isArray(v) &&
        !ArrayBuffer.isView(v) && ('re' in v) && ('im' in v)) {
      var n = v.re.length;
      if (!v.im || v.im.length !== n) {
        throw new TypeError('RingdownCore: ' + name + '.re/.im length mismatch');
      }
      return { re: Float64Array.from(v.re), im: Float64Array.from(v.im) };
    }
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      if (isNumericArray(v)) {
        return { re: Float64Array.from(v), im: new Float64Array(v.length) };
      }
      var re = new Float64Array(v.length);
      var im = new Float64Array(v.length);
      for (var i = 0; i < v.length; i++) {
        var c = toComplex(v[i]);
        re[i] = c.re; im[i] = c.im;
      }
      return { re: re, im: im };
    }
    throw new TypeError('RingdownCore: ' + name + ' is not a recognisable complex series');
  }

  /* ---------------------------------------------------------- dampedExp */

  /**
   * exp(-i * omega * (t - t0)) for one scalar time.
   * @param {number} t
   * @param {number} t0  reference time (phase/amplitude origin)
   * @param {[number,number]|{re:number,im:number}} omega
   * @returns {{re:number, im:number}}
   */
  function dampedExp(t, t0, omega) {
    var w = toComplex(omega);
    var dt = Number(t) - Number(t0 || 0);
    // -i*(wr + i*wi)*dt = wi*dt - i*wr*dt
    var env = Math.exp(w.im * dt);
    var ph = -w.re * dt;
    return { re: env * Math.cos(ph), im: env * Math.sin(ph) };
  }

  /**
   * Propagate excitation coefficients from one reference time to another:
   * C_n(tTo) = C_n(tFrom) * exp(-i * omega_n * (tTo - tFrom)).
   * The propagated series sum_n C_n(tTo) exp(-i omega_n (t - tTo)) is then
   * identical (up to round-off) to the original sum for every t.
   * @returns {Array<Array<number>>} propagated C_n as [re, im] pairs.
   */
  function propagateCoeffs(coeffs, omegas, tFrom, tTo) {
    var dt = Number(tTo) - Number(tFrom);
    var out = new Array(coeffs.length);
    for (var n = 0; n < coeffs.length; n++) {
      var c = toComplex(coeffs[n]);
      var w = toComplex(omegas[n]);
      var env = Math.exp(w.im * dt);
      var ph = -w.re * dt;
      var cos = Math.cos(ph), sin = Math.sin(ph);
      // (c.re + i c.im) * (env cos + i env sin)
      out[n] = [env * (c.re * cos - c.im * sin), env * (c.re * sin + c.im * cos)];
    }
    return out;
  }

  /* --------------------------------------------------------- overtoneSum */

  /**
   * Sum of damped modes: sum_n C_n * exp(-i * omega_n * (t - t0)).
   *
   * @param {ArrayLike<number>|number} tArray  sample times (a lone number
   *        is treated as a one-element array)
   * @param {number} t0  reference time at which coeffs are defined
   * @param {Array} coeffsArray  C_n as [re, im] pairs (or {re, im} objects)
   * @param {Array} omegasArray  omega_n, same format/order as coeffsArray
   * @returns an Array of {re, im} objects (one per t) that ALSO carries
   *        parallel Float64Arrays as `.re` and `.im`:
   *        result[i], result.re[i], result.im[i] all describe sample i.
   *        In particular a single-mode sum at t = t0 returns exactly C0.
   */
  function overtoneSum(tArray, t0, coeffsArray, omegasArray) {
    if (!coeffsArray || !omegasArray) {
      throw new TypeError('RingdownCore.overtoneSum: coeffs and omegas are required');
    }
    var ts = (typeof tArray === 'number') ? [tArray] : Array.from(tArray);
    var tRef = (t0 === undefined || t0 === null) ? 0 : Number(t0);
    var nModes = coeffsArray.length;
    if (omegasArray.length < nModes) {
      throw new RangeError('RingdownCore.overtoneSum: fewer omegas than coeffs');
    }
    var re = new Float64Array(ts.length);
    var im = new Float64Array(ts.length);
    var C = [], W = [];
    for (var n = 0; n < nModes; n++) {
      C.push(toComplex(coeffsArray[n]));
      W.push(toComplex(omegasArray[n]));
    }
    for (var i = 0; i < ts.length; i++) {
      var dt = Number(ts[i]) - tRef;
      var sre = 0, sim = 0;
      for (var m = 0; m < nModes; m++) {
        var env = Math.exp(W[m].im * dt);
        var ph = -W[m].re * dt;
        var cos = Math.cos(ph), sin = Math.sin(ph);
        var ere = env * cos, eim = env * sin;
        sre += C[m].re * ere - C[m].im * eim;
        sim += C[m].re * eim + C[m].im * ere;
      }
      re[i] = sre; im[i] = sim;
    }
    var out = new Array(ts.length);
    for (var j = 0; j < ts.length; j++) out[j] = { re: re[j], im: im[j] };
    out.re = re;
    out.im = im;
    return out;
  }

  /* ------------------------------------------------------------- mismatch */

  // Trapezoid integral of a real series sampled at t (non-uniform allowed).
  function trapzReal(f, t) {
    var s = 0;
    for (var i = 0; i < t.length - 1; i++) {
      s += 0.5 * (f[i] + f[i + 1]) * (t[i + 1] - t[i]);
    }
    return s;
  }

  function lengthsOf(h, m, t) {
    var n = t.length;
    if (h.re.length !== n || m.re.length !== n) {
      throw new RangeError('RingdownCore.mismatch: series and t length mismatch');
    }
    return n;
  }

  /**
   * Mismatch between a numerical-relativity series and a model series
   * (thesis Eq. 21/22, trapezoid inner product):
   *   1 - Re( <hNR, hM> ) / (|hNR| * |hM|),  <a, b> = ∫ a conj(b) dt.
   *
   * Two calling conventions are supported:
   *   mismatch(hRe, hIm, mRe, mIm, t)   five numeric arrays (preferred);
   *   mismatch(hNR, hModel, t)          each series as {re, im}, an array
   *                                     of {re, im} / [re, im], or a plain
   *                                     real numeric array.
   * A 4-argument form mismatch(hRe, hIm, mRe, mIm) uses t = 0..n-1, and a
   * 2-argument form mismatch(hNR, hModel) does the same.
   *
   * @returns {number} mismatch in [0, 2]; 0 for identical series, and 1
   *          when either series has (numerically) zero norm, matching the
   *          stage-1 Python implementation.
   */
  function mismatch() {
    var h, m, t;
    if (arguments.length >= 5) {
      h = { re: Float64Array.from(arguments[0]), im: Float64Array.from(arguments[1]) };
      m = { re: Float64Array.from(arguments[2]), im: Float64Array.from(arguments[3]) };
      t = Float64Array.from(arguments[4]);
    } else if (arguments.length === 4) {
      h = { re: Float64Array.from(arguments[0]), im: Float64Array.from(arguments[1]) };
      m = { re: Float64Array.from(arguments[2]), im: Float64Array.from(arguments[3]) };
      t = Float64Array.from({ length: h.re.length }, function (_, i) { return i; });
    } else if (arguments.length === 3) {
      h = toSeries(arguments[0], 'hNR');
      m = toSeries(arguments[1], 'hModel');
      t = Float64Array.from(arguments[2]);
    } else if (arguments.length === 2) {
      h = toSeries(arguments[0], 'hNR');
      m = toSeries(arguments[1], 'hModel');
      t = Float64Array.from({ length: h.re.length }, function (_, i) { return i; });
    } else {
      throw new TypeError('RingdownCore.mismatch: expected 2, 3, 4 or 5 arguments');
    }
    var n = lengthsOf(h, m, t);
    if (n < 2) return 1;

    var numRe = new Float64Array(n);   // Re(h * conj(m)) = hre*mre + him*mim
    var hSq = new Float64Array(n);     // |h|^2
    var mSq = new Float64Array(n);     // |m|^2
    for (var i = 0; i < n; i++) {
      numRe[i] = h.re[i] * m.re[i] + h.im[i] * m.im[i];
      hSq[i] = h.re[i] * h.re[i] + h.im[i] * h.im[i];
      mSq[i] = m.re[i] * m.re[i] + m.im[i] * m.im[i];
    }
    var n1 = Math.sqrt(Math.max(0, trapzReal(hSq, t)));
    var n2 = Math.sqrt(Math.max(0, trapzReal(mSq, t)));
    if (!(n1 > 1e-14) || !(n2 > 1e-14)) return 1;
    var ratio = trapzReal(numRe, t) / (n1 * n2);
    if (ratio > 1) ratio = 1;          // Cauchy-Schwarz bound; round-off guard
    if (ratio < -1) ratio = -1;
    return 1 - ratio;
  }

  var RingdownCore = {
    overtoneSum: overtoneSum,
    mismatch: mismatch,
    dampedExp: dampedExp,
    propagateCoeffs: propagateCoeffs,
    // exposed for reuse/testing convenience
    _trapzReal: trapzReal,
    _toComplex: toComplex
  };

  global.RingdownCore = RingdownCore;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RingdownCore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
