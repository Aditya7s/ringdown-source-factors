/*
 * Nonlinear ringdown visualisation: the (4,4) harmonic of a newborn remnant.
 *
 * A WebGL raymarched (sphere-traced) sphere whose SURFACE is deformed by the
 * schematic (4,4) angular pattern cos(4phi)*sin^2(theta):
 *   deform(phi,theta,t) = Re[(A440 e^(-i*w440*u) + Aq e^(-2i*w220*u))]
 *                          * cos(4phi) * sin^2(theta)
 * with amplitudes/frequencies/damping from the stage-05 Mitman/Bucciotti
 * (4,4) fit to SXS:BBH:0305 at t0 = 20M (suppDQ model; see CONSTANTS below).
 * Expanding GW ripples in the equatorial plane: bright rings at the ACTIVE
 * (4,4) frequency (w440 in linear mode, 2*w220 in quadratic mode), faint teal
 * reference rings at w220.
 *
 * Timeline t in [0,1], 24 s loop at 1x. Each half replays the same 15 Mf
 * window from the fit point (0.8 s per Mf at 1x): first half linear-only,
 * second half + quadratic (auto mode; manual override buttons/mode param).
 * Honest limits (also on the page): schematic pattern and phases (the true
 * (4,4) pattern is ~ sin^4(theta) e^(i4phi)); exaggerated deformation;
 * Mitman et al. factor out spheroidal mixing, this viz does not; the (4,4,1)
 * overtone is omitted. NOT NR data and NOT a ray-traced Kerr shadow.
 *
 * URL contract (for GIF capture):
 *   ?t=<0..1>            timeline position
 *   ?still=1             one static frame at t (no rAF loop); every uniform
 *                        is a pure function of t (drag offset excepted)
 *   ?mode=auto|linear|quad   initial model (default auto)
 * window.__NL_STATS__ = { playing, t, mode, modeRequested, tRelMf }
 * window.NonlinearViz = { computeState, setT, setMode, getState }
 *
 * If WebGL is unavailable a 2D-canvas schematic driven by the same
 * computeState() is used (as in ../binary).
 */
(function () {
  'use strict';

  /* ================= physics constants (stage-05 summary.json) =================
   * Source: reproduction/05_more_papers/01_mitman_bucciotti_44_quadratic/
   *         results/summary.json, headline_t0_20 (suppDQ model, t0 = 20M).
   * Units: total mass M = 1 unless suffixed Mf. Mf = 0.9520329397043087 M,
   * chi_f = 0.6920851868170296 (BBH:0305). */
  var MF = 0.9520329397043087;

  var W440_RE = 1.1929423633899119;          // omega_44n_total_mass["0"].re  (/M)
  var W440_IM = -0.088860496755356;          // omega_44n_total_mass["0"].im
  var W220_RE = 0.5557819110474262;          // omega_220_total_mass.re
  var W220_IM = -0.08517234578279005;        // omega_220_total_mass.im
  var WQUAD_RE = 1.1115638220948525;         // omega_quad_220x220_total_mass.re (= 2*W220_RE)
  var WQUAD_IM = -0.1703446915655801;        // (= 2*W220_IM)

  var TAU440_M = -1 / W440_IM;               // 11.25359452753367 M (summary sanity.tau_440_total_M)
  var TAUQUAD_M = -1 / WQUAD_IM;             //  5.870450031693622 M (summary sanity.tau_quad_total_M)
  var TAU220_M = -1 / W220_IM;               // 11.74... M = 12.33 Mf

  /* Peak-referenced amplitudes (headline_t0_20): amplitudes referred back to
   * the |h22| peak, from the suppDQ fit at t0 = 20M. NOTE the normalisation:
   * the ratio of the t0 coefficients themselves is 0.947; the peak-referenced
   * ratio is 4.83 because the quadratic (tau = 5.87M) grows faster going
   * back to the peak. This page uses the peak-referenced pair at replay
   * start (u = 0) and says so in its captions. */
  var A440_PEAKREF = 0.037242195033174885;   // peakref_abs_A440_suppDQ
  var AQUAD_PEAKREF = 0.17989803362402124;   // peakref_abs_Aquad_suppDQ
  var RATIO_PEAKREF = AQUAD_PEAKREF / A440_PEAKREF; // 4.830489541869653

  /* R_suppDQ = Aquad / (A220_N1)^2 with spherical NR coefficients, no
   * spheroidal-mixing factoring (headline_t0_20.R_suppDQ_over_A220_N1):
   * 0.18777501715832232 * exp(-0.007546964456640014 i). */
  var R_ABS = 0.18777501715832232;
  var R_PHASE = -0.007546964456640014;
  var R_RE = 0.1877696696636248;
  var R_IM = -0.0014171179278624822;

  /* Schematic display scale: deformation fraction = DEFORM_GAIN * (peak-ref
   * amplitude) * envelope * cos(phase). Gain 2.0 -> linear peak deformation
   * 7.4% of the radius, quadratic peak 36.0%. Stated on the page. */
  var DEFORM_GAIN = 2.0;
  var D440 = DEFORM_GAIN * A440_PEAKREF;     // 0.074484...
  var DQUAD = DEFORM_GAIN * AQUAD_PEAKREF;   // 0.359796...

  /* Pattern phases at replay start: schematic display choices (the headline
   * summary gives |A440|, |Aquad| and the R phase, not the individual A
   * phases). Chosen so the t = 0.25 / 0.75 QA stills show near-maximal
   * deformation. */
  var PHASE440_0 = 0.90;
  var PHASEQUAD_0 = 1.49;

  /* Replay window: each half-loop replays 15 Mf from the fit point. */
  var SEGMENT_MF = 15;
  var SEGMENT_M = SEGMENT_MF * MF;           // 14.28049409605663 M
  var LOOP_SEC = 24;                         // at 1x: 12 s per segment, 0.8 s/Mf

  /* Visual wavenumber scale for the equatorial ripples (scene units where
   * the sphere radius is ~1.18): k = RIPPLE_K_SCALE * Re(omega). The (2,2)
   * reference rings therefore sit at half the bright (4,4) wavenumber. */
  var RIPPLE_K_SCALE = 3.4;

  var CONSTANTS = {
    MF: MF, chiF: 0.6920851868170296,
    w440: { re: W440_RE, im: W440_IM }, w220: { re: W220_RE, im: W220_IM },
    wQuad: { re: WQUAD_RE, im: WQUAD_IM },
    tau440M: TAU440_M, tauQuadM: TAUQUAD_M, tau220M: TAU220_M,
    A440PeakRef: A440_PEAKREF, AquadPeakRef: AQUAD_PEAKREF,
    ratioPeakRef: RATIO_PEAKREF,
    R: { abs: R_ABS, phase: R_PHASE, re: R_RE, im: R_IM },
    deformGain: DEFORM_GAIN, D440: D440, Dquad: DQUAD,
    phase4400: PHASE440_0, phaseQuad0: PHASEQUAD_0,
    segmentMf: SEGMENT_MF, segmentM: SEGMENT_M, loopSec: LOOP_SEC
  };

  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }

  function normaliseMode(m) {
    if (m === 'linear' || m === '440') return 'linear';
    if (m === 'quad' || m === 'quadratic') return 'quad';
    return 'auto';
  }

  /* Auto: first half of the loop is the linear-only replay, second half the
   * +quadratic replay of the same 15 Mf window. Manual modes override. */
  function resolveMode(modeRequested, t) {
    var m = normaliseMode(modeRequested);
    if (m === 'linear' || m === 'quad') return m;
    return (t < 0.5) ? 'linear' : 'quad';
  }

  /* ================= computeState: pure function of (t, mode) =================
   * u = elapsed replay time (total-mass M) since the fit point, from the
   * segment-local clock: s = t/0.5 in the first half, (t-0.5)/0.5 in the
   * second, u = s * 15 Mf. The clock depends on the half-loop position only
   * (not on the manual override), so a manual toggle compares the two models
   * over the same replay window. */
  function computeState(t, mode) {
    var tt = clamp01(typeof t === 'number' && isFinite(t) ? t : 0);
    var modeRequested = normaliseMode(mode);
    var resolved = resolveMode(modeRequested, tt);
    var quadIncluded = (resolved === 'quad');

    var segmentProgress = (tt < 0.5) ? tt / 0.5 : (tt - 0.5) / 0.5;
    var uM = segmentProgress * SEGMENT_M;
    var uMf = segmentProgress * SEGMENT_MF;

    var env440 = Math.exp(-uM / TAU440_M);
    var envQuad = Math.exp(-uM / TAUQUAD_M);
    var env220 = Math.exp(-uM / TAU220_M);

    var phase440 = PHASE440_0 + W440_RE * uM;
    var phaseQuad = PHASEQUAD_0 + WQUAD_RE * uM;
    var phase220 = W220_RE * uM;

    /* Re[A e^(-i w u)] with A real positive at replay start and
     * w = wRe - i/tau gives amp * e^(-u/tau) * cos(wRe*u + phi0). */
    var osc440 = Math.cos(phase440);
    var oscQuad = Math.cos(phaseQuad);

    var deform440 = D440 * env440 * osc440;
    var deformQuadModel = DQUAD * envQuad * oscQuad;
    var deformQuad = quadIncluded ? deformQuadModel : 0;

    var amp440 = A440_PEAKREF * env440;          // peak-ref amplitude propagated to u
    var ampQuadModel = AQUAD_PEAKREF * envQuad;

    var rippleEnv;
    if (quadIncluded) {
      var num = Math.sqrt(Math.pow(amp440, 2) + Math.pow(ampQuadModel, 2));
      var den = Math.sqrt(Math.pow(A440_PEAKREF, 2) + Math.pow(AQUAD_PEAKREF, 2));
      rippleEnv = num / den;
    } else {
      rippleEnv = env440;
    }
    var activeFreqRe = quadIncluded ? WQUAD_RE : W440_RE;
    var activePhase = quadIncluded ? phaseQuad : phase440;

    var manual = (modeRequested !== 'auto');
    var stageName, stageText;
    if (!quadIncluded) {
      stageName = 'Linear (4,4) only';
      stageText = 'Linear (4,4,0) only: \u03c9\u2084\u2084\u2080 = 1.19294 \u2212 0.08886i /M, \u03c4\u2084\u2084\u2080 = 11.25 M. ' +
        'Bright teal rings at \u03c9\u2084\u2084\u2080; faint blue rings are the (2,2) reference.' +
        (manual ? ' (Manual override.)' : '');
    } else {
      stageName = '+ Quadratic 220\u00d7220';
      stageText = 'Quadratic added: \u03c9quad = 2\u03c9\u2082\u2082\u2080, \u03c4quad = 5.87 M. Starts 4.83\u00d7 linear, ' +
        'ends at 9% (linear 28%). t=0.5 switch = comparison.' +
        (manual && tt < 0.5 ? ' (Manual override.)' : '');
    }

    return {
      t: tt, modeRequested: modeRequested, mode: resolved, quadIncluded: quadIncluded,
      segmentProgress: segmentProgress, tRelM: uM, tRelMf: uMf,
      omega440: { re: W440_RE, im: W440_IM }, omega220: { re: W220_RE, im: W220_IM },
      omegaQuad: { re: WQUAD_RE, im: WQUAD_IM },
      tau440M: TAU440_M, tauQuadM: TAUQUAD_M, tau220M: TAU220_M,
      A440PeakRef: A440_PEAKREF, AquadPeakRef: AQUAD_PEAKREF, ratioPeakRef: RATIO_PEAKREF,
      R: { abs: R_ABS, phase: R_PHASE, re: R_RE, im: R_IM },
      env440: env440, envQuad: envQuad, env220: env220,
      amp440: amp440, ampQuadModel: ampQuadModel,
      ampQuad: quadIncluded ? ampQuadModel : 0,
      ratioEnv: (ampQuadModel / amp440),
      phase440: phase440, phaseQuad: phaseQuad, phase220: phase220,
      osc440: osc440, oscQuad: oscQuad,
      deform440: deform440, deformQuad: deformQuad, deformQuadModel: deformQuadModel,
      deformTotal: deform440 + deformQuad,
      ripple: {
        activeFreqRe: activeFreqRe, activePhase: activePhase, env: rippleEnv,
        refFreqRe: W220_RE, refPhase: phase220, refEnv: env220,
        kActive: RIPPLE_K_SCALE * activeFreqRe, kRef: RIPPLE_K_SCALE * W220_RE
      },
      /* base azimuth -pi/2: the front centre sits at a pattern maximum and
       * the silhouette limbs at phi = 0, pi (cos(4phi) = 1), so the
       * deformation reads on both the face bands and the outline. Slow
       * drift +-0.06 rad within each replay; user drag adds an offset. */
      camAz: -Math.PI / 2 + (segmentProgress - 0.5) * 0.12, camEl: 0.42,
      stageName: stageName, stageText: stageText
    };
  }

  /* ================= browser app (guarded: skipped under Node) ================= */
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { computeState: computeState, resolveMode: resolveMode, CONSTANTS: CONSTANTS };
    }
    return;
  }

  var canvas = document.getElementById('nonlinear-canvas');
  var playBtn = document.getElementById('nonlinear-playpause');
  var scrub = document.getElementById('nonlinear-scrub');
  var speedSel = document.getElementById('nonlinear-speed');
  var readout = document.getElementById('nonlinear-readout');
  var stageNameEl = document.getElementById('nonlinear-stage-name');
  var stageTextEl = document.getElementById('nonlinear-stage-text');
  var modeBtns = Array.prototype.slice.call(document.querySelectorAll('.nonlinear-mode-btn'));

  function param(name) {
    try {
      var p = new URLSearchParams(window.location.search || '');
      var v = p.get(name);
      return v === null ? null : v;
    } catch (e) { return null; }
  }

  var stillMode = param('still') === '1';
  var reduced = false;
  try {
    reduced = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { reduced = false; }

  var tParam = param('t');
  var tInit = (tParam !== null && tParam !== '') ? clamp01(parseFloat(tParam) || 0)
    : (reduced ? 0.35 : 0);

  var state = {
    t: tInit,
    paused: stillMode || reduced,
    speed: 1,
    modeRequested: normaliseMode(param('mode') || 'auto'),
    userAz: 0, userEl: 0,
    renderScale: 1
  };

  /* ---------------- WebGL setup ---------------- */
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: false, alpha: false }) ||
         canvas.getContext('experimental-webgl');
  } catch (e) { gl = null; }

  var FRAG_SRC = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uDeform440, uDeformQuad;',
    'uniform float uEnv440, uEnvQuad;',
    'uniform float uPhase440, uPhaseQuad, uPhase220;',
    'uniform float uRippleAmp, uRippleRefAmp, uRippleK, uRippleRefK;',
    'uniform float uCamAz, uCamEl;',
    'uniform float uQuad;',
    '',
    'float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32);',
    '  return fract((p.x + p.y) * p.z); }',
    '',
    'float patternAt(vec3 p){',
    '  vec3 d = p / max(length(p), 1e-5);',
    '  float st2 = 1.0 - d.y * d.y;',
    '  float phi = atan(d.z, d.x);',
    '  return cos(4.0 * phi) * st2;',
    '}',
    'float sdfScene(vec3 p){',
    '  float r = length(p);',
    '  float pat = patternAt(p);',
    '  float R = 1.18 * (1.0 + (uDeform440 + uDeformQuad) * pat);',
    '  return r - R;',
    '}',
    'vec3 sdfNormal(vec3 p){',
    '  float e = 0.0035;',
    '  vec2 k = vec2(1.0, -1.0);',
    '  vec3 n = normalize(k.xyy * sdfScene(p + k.xyy * e) + k.yyx * sdfScene(p + k.yyx * e) +',
    '                     k.yxy * sdfScene(p + k.yxy * e) + k.xxx * sdfScene(p + k.xxx * e));',
    '  return n;',
    '}',
    'vec3 background(vec3 dir){',
    '  float g = 0.5 + 0.5 * dir.y;',
    '  vec3 col = mix(vec3(0.012, 0.016, 0.03), vec3(0.03, 0.045, 0.085), g);',
    '  vec3 cell = floor(dir * 170.0);',
    '  float h = hash13(cell);',
    '  float star = step(0.9985, h) * (0.10 + 0.22 * fract(h * 71.7));',
    '  col += vec3(0.75, 0.82, 1.0) * star;',
    '  return col;',
    '}',
    'void main(){',
    '  vec2 p = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;',
    '  p.x -= 0.30;',
    '  float ce = cos(uCamEl), se = sin(uCamEl);',
    '  float ca = cos(uCamAz), sa = sin(uCamAz);',
    '  vec3 camPos = vec3(ce * ca, se, ce * sa) * 4.35;',
    '  vec3 fwd = normalize(-camPos);',
    '  vec3 rgt = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));',
    '  vec3 up2 = cross(rgt, fwd);',
    '  vec3 dir = normalize(fwd * 1.55 + rgt * p.x + up2 * p.y);',
    '  vec3 ro = camPos;',
    '',
    '  vec3 col = background(dir);',
    '',
    '  /* ---- deformed sphere: bounding-sphere gate + sphere tracing ---- */',
    '  float deformSum = uDeform440 + uDeformQuad;',
    '  float Rmax = 1.18 * (1.0 + abs(deformSum));',
    '  float bq = dot(ro, dir);',
    '  float disc = bq * bq - (dot(ro, ro) - Rmax * Rmax);',
    '  float hitT = -1.0;',
    '  vec3 hitP = vec3(0.0);',
    '  if (disc > 0.0) {',
    '    float t0 = max(-bq - sqrt(disc), 0.05);',
    '    vec3 pp = ro + dir * t0;',
    '    float tt = t0;',
    '    for (int i = 0; i < 120; i++) {',
    '      float d = sdfScene(pp);',
    '      if (d < 0.0015) { hitT = tt; hitP = pp; break; }',
    '      tt += max(d * 0.30, 0.004);',
    '      pp = ro + dir * tt;',
    '      if (tt > 9.0) break;',
    '    }',
    '  }',
    '  if (hitT > 0.0) {',
    '    vec3 N = sdfNormal(hitP);',
    '    vec3 V = -dir;',
    '    vec3 L = normalize(vec3(-0.45, 0.65, 0.55));',
    '    float diff = clamp((dot(N, L) + 0.65) / 1.65, 0.0, 1.0);',
    '    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
    '    float pat = patternAt(hitP);',
    '    float linPat = uDeform440 * pat;',
    '    float quadPat = uDeformQuad * pat;',
    '    vec3 surf = vec3(0.085, 0.105, 0.16) * (0.22 + 0.95 * diff);',
    '    vec3 nd = hitP / max(length(hitP), 1e-5);',
    '    float lat = abs(fract((nd.y * 0.5 + 0.5) * 10.0) - 0.5);',
    '    float latLine = smoothstep(0.44, 0.5, lat);',
    '    surf += vec3(0.35, 0.42, 0.55) * latLine * 0.10 * (0.3 + 0.7 * diff);',
    '    float pL = max(linPat, 0.0), pQ = max(quadPat, 0.0);',
    '    float tot = pL + pQ;',
    '    float fracQ = pQ / max(tot, 1e-5);',
    '    vec3 tint = mix(vec3(0.10, 0.80, 0.85), vec3(1.0, 0.62, 0.20), fracQ);',
    '    surf += tint * smoothstep(0.0, 0.02, tot) * (0.40 + 0.55 * diff) * 0.85;',
    '    float dent = smoothstep(0.0, -0.03, linPat + quadPat);',
    '    surf *= 1.0 - 0.30 * dent;',
    '    vec3 H = normalize(L + V);',
    '    surf += vec3(1.0, 0.92, 0.80) * pow(max(dot(N, H), 0.0), 60.0) * 0.55;',
    '    vec3 rimCol = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.62, 0.20), uQuad);',
    '    surf += rimCol * fres * (0.55 + 0.45 * uEnv440);',
    '    col = surf;',
    '  }',
    '',
    '  /* ---- equatorial plane: expanding GW ripples ---- */',
    '  if (abs(dir.y) > 1e-4) {',
    '    float tp = -ro.y / dir.y;',
    '    if (tp > 0.0 && (hitT < 0.0 || tp < hitT - 0.02)) {',
    '      vec3 qp = ro + dir * tp;',
    '      float r = length(qp.xz);',
    '      if (r > 0.85 && r < 9.0) {',
    '        float phiP = atan(qp.z, qp.x);',
    '        float fade = exp(-(r - 1.2) * 0.26) * smoothstep(0.85, 1.45, r) * smoothstep(9.0, 5.0, r);',
    '        float activePhase = mix(uPhase440, uPhaseQuad, uQuad);',
    '        float crest = pow(0.5 + 0.5 * sin(uRippleK * r - activePhase), 3.0);',
    '        float ang44 = 0.62 + 0.38 * cos(4.0 * phiP - activePhase);',
    '        vec3 ringCol = mix(vec3(0.30, 0.85, 0.90), vec3(1.0, 0.62, 0.25), uQuad);',
    '        vec3 pc = ringCol * crest * ang44 * fade * uRippleAmp * 0.60;',
    '        float crest220 = pow(0.5 + 0.5 * sin(uRippleRefK * r - uPhase220), 3.0);',
    '        float ang22 = 0.62 + 0.38 * cos(2.0 * phiP - uPhase220);',
    '        pc += vec3(0.25, 0.60, 0.95) * crest220 * ang22 * fade * uRippleRefAmp * 0.20;',
    '        pc += vec3(0.045, 0.06, 0.10) * fade;',
    '        col += pc;',
    '      }',
    '    }',
    '  }',
    '',
    '  float vig = 1.0 - 0.32 * dot(gl_FragCoord.xy / uRes - 0.5, gl_FragCoord.xy / uRes - 0.5);',
    '  col *= max(vig, 0.55);',
    '  col = pow(clamp(col, 0.0, 1.5), vec3(0.92));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var VERT_SRC = [
    'attribute vec2 aPos;',
    'void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var prog = null, uni = {}, useFallback2d = false, ctx2d = null;
  if (gl) {
    try {
      function compile(type, src) {
        var sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          var log = gl.getShaderInfoLog(sh);
          gl.deleteShader(sh);
          throw new Error('shader compile: ' + log);
        }
        return sh;
      }
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error('shader link: ' + gl.getProgramInfoLog(prog));
      }
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uRes', 'uDeform440', 'uDeformQuad', 'uEnv440', 'uEnvQuad', 'uPhase440',
       'uPhaseQuad', 'uPhase220', 'uRippleAmp', 'uRippleRefAmp', 'uRippleK',
       'uRippleRefK', 'uCamAz', 'uCamEl', 'uQuad'].forEach(function (n) {
        uni[n] = gl.getUniformLocation(prog, n);
      });
    } catch (e) {
      gl = null;
      prog = null;
    }
  }
  if (!gl) {
    useFallback2d = true;
    try { ctx2d = canvas.getContext('2d'); } catch (e) { ctx2d = null; }
  }

  /* deterministic starfield for the 2D fallback */
  var fbStars = [];
  (function () {
    var seed = 1234567;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    for (var i = 0; i < 140; i++) fbStars.push([rnd(), rnd(), 0.4 + rnd() * 0.6]);
  })();

  function drawFallback(st, w, h) {
    if (!ctx2d) return;
    var g = ctx2d, cx = w * 0.58, cy = h * 0.47, R = Math.min(w, h) * 0.27;
    g.fillStyle = '#070d1d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(200,215,255,0.8)';
    fbStars.forEach(function (s) { g.globalAlpha = 0.25 * s[2]; g.fillRect(s[0] * w, s[1] * h, 1.6, 1.6); });
    g.globalAlpha = 1;
    /* equatorial ripple ellipses (active bright, 220 faint teal reference) */
    var i, rr, rx;
    for (i = 0; i < 7; i++) {
      rx = R * (1.35 + i * 0.62);
      g.beginPath(); g.ellipse(cx, cy, rx, rx * 0.32, 0, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(90,170,240,0.20)'; g.lineWidth = 1.2; g.stroke();
    }
    for (i = 0; i < 9; i++) {
      rr = R * (1.25 + i * 0.42) + st.segmentProgress * R * 0.3;
      rx = rr;
      g.beginPath(); g.ellipse(cx, cy, rx, rx * 0.32, 0, 0, Math.PI * 2);
      g.strokeStyle = st.quadIncluded ? 'rgba(255,170,80,' + (0.5 * st.ripple.env) + ')'
                                      : 'rgba(110,220,228,' + (0.5 * st.ripple.env) + ')';
      g.lineWidth = 2; g.stroke();
    }
    /* deformed outline (schematic projection of the same angular pattern) */
    g.beginPath();
    for (i = 0; i <= 180; i++) {
      var a = (i / 180) * Math.PI * 2;
      var pat = Math.cos(4 * a) * Math.pow(Math.abs(Math.cos(a)), 2);
      var rad = R * (1 + st.deformTotal * pat);
      var x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad * 0.92;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#141e33'; g.fill();
    g.strokeStyle = '#ffb35c'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = st.quadIncluded ? 'rgba(255,170,80,0.85)' : 'rgba(110,220,228,0.85)';
    g.lineWidth = 4;
    g.beginPath();
    for (i = 0; i <= 180; i++) {
      var a2 = (i / 180) * Math.PI * 2;
      var pat2 = Math.cos(4 * a2) * Math.pow(Math.abs(Math.cos(a2)), 2);
      var v = st.quadIncluded ? st.deformQuad * pat2 : st.deform440 * pat2;
      if (v > 0.004) {
        var rad2 = R * (1 + st.deformTotal * pat2);
        var x2 = cx + Math.cos(a2) * rad2, y2 = cy + Math.sin(a2) * rad2 * 0.92;
        if (i === 0) g.moveTo(x2, y2); else g.lineTo(x2, y2);
      }
    }
    g.stroke();
  }

  /* ---------------- rendering / UI ---------------- */
  function resize() {
    var w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || window.innerWidth || 1280;
    var h = canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight) || window.innerHeight || 720;
    var dpr = Math.min(window.devicePixelRatio || 1, 2) * state.renderScale;
    var bw = Math.max(2, Math.round(w * dpr)), bh = Math.max(2, Math.round(h * dpr));
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    if (gl) gl.viewport(0, 0, bw, bh);
    return [bw, bh];
  }

  function fmt(x, d) { return x.toFixed(d); }

  var lastStageKey = '';
  function draw() {
    var st = computeState(state.t, state.modeRequested);
    resize();
    if (gl && prog) {
      gl.useProgram(prog);
      gl.uniform2f(uni.uRes, canvas.width, canvas.height);
      gl.uniform1f(uni.uDeform440, st.deform440);
      gl.uniform1f(uni.uDeformQuad, st.deformQuad);
      gl.uniform1f(uni.uEnv440, st.env440);
      gl.uniform1f(uni.uEnvQuad, st.quadIncluded ? st.envQuad : 0);
      gl.uniform1f(uni.uPhase440, st.phase440);
      gl.uniform1f(uni.uPhaseQuad, st.phaseQuad);
      gl.uniform1f(uni.uPhase220, st.phase220);
      gl.uniform1f(uni.uRippleAmp, st.ripple.env);
      gl.uniform1f(uni.uRippleRefAmp, st.ripple.refEnv);
      gl.uniform1f(uni.uRippleK, st.ripple.kActive);
      gl.uniform1f(uni.uRippleRefK, st.ripple.kRef);
      gl.uniform1f(uni.uCamAz, st.camAz + state.userAz);
      gl.uniform1f(uni.uCamEl, Math.max(-1.25, Math.min(1.35, st.camEl + state.userEl)));
      gl.uniform1f(uni.uQuad, st.quadIncluded ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (useFallback2d) {
      drawFallback(st, canvas.width, canvas.height);
    }
    /* UI sync (cheap DOM writes, same values every frame) */
    var key = st.stageName + '|' + st.modeRequested;
    if (key !== lastStageKey) {
      lastStageKey = key;
      if (stageNameEl) stageNameEl.textContent = st.stageName;
      if (stageTextEl) stageTextEl.textContent = st.stageText;
      modeBtns.forEach(function (b) {
        var on = (b.getAttribute('data-mode') === st.modeRequested);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) b.classList.add('is-active'); else b.classList.remove('is-active');
      });
    }
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(st.t * 1000));
    if (readout) {
      var s = 't = ' + fmt(st.t, 2) + ' \u00b7 replay ' + fmt(st.tRelMf, 1) + '/15 Mf \u00b7 |A440| ' +
        fmt(st.amp440, 4);
      if (st.quadIncluded) {
        s += ' \u00b7 |Aq| ' + fmt(st.ampQuad, 4) + ' \u00b7 Aq/A440 env ' + fmt(st.ratioEnv, 2) + '\u00d7';
      }
      readout.textContent = s;
    }
    try {
      window.__NL_STATS__ = {
        playing: (!state.paused && !stillMode), t: st.t, mode: st.mode,
        modeRequested: st.modeRequested, tRelMf: st.tRelMf, tRelM: st.tRelM
      };
    } catch (e) { /* ignore */ }
    return st;
  }

  var rafId = 0, lastTs = 0, emaDt = 16;
  function frame(ts) {
    rafId = 0;
    if (state.paused || stillMode || document.hidden) { lastTs = 0; return; }
    if (lastTs) {
      var dt = ts - lastTs;
      emaDt = emaDt * 0.9 + Math.min(dt, 100) * 0.1;
      var target = 1;
      if (emaDt > 30) target = 0.6; else if (emaDt > 22) target = 0.8;
      if (target !== state.renderScale) { state.renderScale = target; }
      state.t += (dt / 1000) * state.speed / LOOP_SEC;
      if (state.t >= 1) state.t -= 1;
    }
    lastTs = ts;
    draw();
    rafId = window.requestAnimationFrame(frame);
  }
  function start() {
    if (!rafId && !state.paused && !stillMode && !document.hidden) {
      lastTs = 0; rafId = window.requestAnimationFrame(frame);
    }
  }
  function stop() { if (rafId) window.cancelAnimationFrame(rafId); rafId = 0; lastTs = 0; }

  function setPaused(p) {
    state.paused = p;
    if (playBtn) {
      playBtn.textContent = p ? 'Play' : 'Pause';
      playBtn.setAttribute('aria-pressed', p ? 'false' : 'true');
    }
    if (p) { stop(); draw(); } else { start(); }
  }
  function userInteracted() { if (stillMode) stillMode = false; }

  if (playBtn) playBtn.addEventListener('click', function () {
    userInteracted();
    setPaused(!state.paused);
  });
  if (scrub) scrub.addEventListener('input', function () {
    userInteracted();
    state.t = clamp01(parseFloat(scrub.value || '0') / 1000);
    if (state.paused || stillMode) draw(); else draw();
  });
  if (speedSel) speedSel.addEventListener('change', function () {
    var v = parseFloat(speedSel.value || '1');
    state.speed = (v === 0.5 || v === 2) ? v : 1;
  });
  modeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      userInteracted();
      state.modeRequested = normaliseMode(b.getAttribute('data-mode'));
      lastStageKey = ''; /* force button/stage refresh */
      draw();
    });
  });

  /* camera drag on the canvas */
  var dragging = false, lastPX = 0, lastPY = 0;
  canvas.addEventListener('pointerdown', function (ev) {
    dragging = true; lastPX = ev.clientX; lastPY = ev.clientY;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    userInteracted();
  });
  canvas.addEventListener('pointermove', function (ev) {
    if (!dragging) return;
    state.userAz += (ev.clientX - lastPX) * 0.005;
    state.userEl += (ev.clientY - lastPY) * 0.005;
    state.userEl = Math.max(-1.7, Math.min(1.7, state.userEl));
    lastPX = ev.clientX; lastPY = ev.clientY;
    if (state.paused || stillMode) draw();
  });
  canvas.addEventListener('pointerup', function () { dragging = false; });
  canvas.addEventListener('pointercancel', function () { dragging = false; });
  canvas.addEventListener('dblclick', function () {
    state.userAz = 0; state.userEl = 0;
    if (state.paused || stillMode) draw();
  });

  document.addEventListener('keydown', function (ev) {
    var tag = (ev.target && ev.target.tagName) || '';
    if (tag === 'INPUT' && ev.key !== ' ') return;
    if (ev.key === ' ') {
      ev.preventDefault(); userInteracted(); setPaused(!state.paused);
    } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      userInteracted();
      state.t = clamp01(state.t + (ev.key === 'ArrowRight' ? 0.01 : -0.01));
      draw();
    } else if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
      userInteracted();
      state.modeRequested = ['auto', 'linear', 'quad'][parseInt(ev.key, 10) - 1];
      lastStageKey = '';
      draw();
    }
  });

  window.addEventListener('resize', function () { if (state.paused || stillMode) draw(); });
  if (window.ResizeObserver) {
    var ro = new window.ResizeObserver(function () { if (state.paused || stillMode) draw(); });
    ro.observe(canvas.parentElement || canvas);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else if (!state.paused && !stillMode) start();
  });

  /* initial paint + API */
  setPaused(state.paused);
  draw();
  start();
  try {
    window.__NL_STATS__ = {
      playing: (!state.paused && !stillMode), t: state.t,
      mode: resolveMode(state.modeRequested, state.t),
      modeRequested: state.modeRequested,
      tRelMf: computeState(state.t, state.modeRequested).tRelMf,
      tRelM: computeState(state.t, state.modeRequested).tRelM
    };
  } catch (e) { /* ignore */ }
  window.NonlinearViz = {
    computeState: computeState, resolveMode: resolveMode, CONSTANTS: CONSTANTS,
    setT: function (t) {
      userInteracted();
      state.t = clamp01(typeof t === 'number' ? t : 0);
      draw();
    },
    setMode: function (m) {
      userInteracted();
      state.modeRequested = normaliseMode(m);
      lastStageKey = '';
      draw();
    },
    getState: function () { return computeState(state.t, state.modeRequested); }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      computeState: computeState, resolveMode: resolveMode, CONSTANTS: CONSTANTS
    };
  }
})();
