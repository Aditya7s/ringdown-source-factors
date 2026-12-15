"""
Pure-Python (mpmath + qnm) Mano-Suzuki-Takasugi (MST) quasinormal
excitation factors E_22n — the Python-only replacement for the thesis's
Mathematica step (thesis Sec. 3.1-3.3, Eqs. 26-48).

Port of the Mathematica package KerrMSTNu.m (Sasaki-Tagoshi formalism;
see KerrMSTNu.m in ../01_thesis_python_mathematica/mathematica/packages/),
validated mode-by-mode against the Mathematica driver output
(excitation_factors_mathematica.csv) and against
  * Zhang-Berti (via Oshita 2021 Table VI) E^(ZB) at a=0.8, n=0..3
  * Oshita (2021) Table I E^(O) at a=0.7 / 0.8
  * Oshita (2021) Table IV E^(O) at a=0.6921 (SXS:BBH:0305 remnant)

Conventions (identical to the Mathematica driver):
  eps = 2*omega, kappa = sqrt(1-a^2), tau = (eps - m*a)/kappa,
  eps_p = (eps+tau)/2, lambda = A_lm - 2 a m omega + (a omega)^2
  (all with remnant mass M = 1; omega/A from the `qnm` package).
  E^(ZB) = Bref * P_ref / (P_inc * 2 * omega * dBinc/domega)
  E^(O)  = E^(ZB) / [(2 omega)^2 exp(2i omega t_s(a))]
with P_inc/P_ref the thesis Eq. 46/45 phase factors and t_s(a) the
Oshita Table VI time-shift table (PCHIP interpolation here, matching
Mathematica Interpolation[] to <=0.08% in |E^(O)|; linear interpolation
errs by up to 1.2% — see stage 3.5 sensitivity check).

nu determination: continuation in omega from omega0 = 0.01 (seeded at the
omega -> 0 root nu = -2 of the n0 = -1 continued-fraction equation) to the
target QNM omega in fixed steps, seeded from the previous step — the
thesis NuLineFinder strategy. Direct root-finding at the target omega is
NOT used: it converges to spurious exact half-integer roots (documented
in docs/02-python-tooling-qnm-mst.md Sec. 11.2).

Dependencies: mpmath, qnm (with scipy). No Mathematica.
"""
import mpmath as mp

mp.mp.dps = 50

S_SPIN = -2
L_MODE = 2
M_MODE = 2

# Oshita (2021) Table VI t_s(a) (= thesis notebook aVals table)
TS_TABLE = [(0.3, 0.146100), (0.4, 0.262800), (0.5, 0.424605),
            (0.6, 0.649046), (0.7, 0.962042), (0.8, 1.424616),
            (0.9, 2.227500), (0.99, 4.778240)]


_TS_PCHIP = None


def t_s_of(a):
    """t_s(a) via PCHIP (shape-preserving cubic Hermite) interpolation of
    the Oshita Table VI points — matches Mathematica Interpolation[]
    (the thesis driver's default) to <=0.08% in |E^(O)| at a=0.692,
    whereas linear interpolation errs by up to 1.2% (stage 3.5 check).
    Falls back to linear if scipy is unavailable."""
    global _TS_PCHIP
    a = float(a)
    xs = [p[0] for p in TS_TABLE]
    ys = [p[1] for p in TS_TABLE]
    if a <= xs[0]:
        return mp.mpf(str(ys[0]))
    if a >= xs[-1]:
        return mp.mpf(str(ys[-1]))
    try:
        if _TS_PCHIP is None:
            from scipy.interpolate import PchipInterpolator
            _TS_PCHIP = PchipInterpolator(xs, ys)
        return mp.mpf(str(float(_TS_PCHIP(a))))
    except Exception:
        for (x0, y0), (x1, y1) in zip(TS_TABLE[:-1], TS_TABLE[1:]):
            if x0 <= a <= x1:
                return mp.mpf(str(y0 + (y1 - y0) * (a - x0) / (x1 - x0)))
        raise AssertionError


def _mpc(z):
    return mp.mpc(z.real, z.imag) if hasattr(z, "real") else mp.mpc(z)


# ------------------------------------------------------------ CF machinery
def cfk(f, g, kmin, kmax):
    """Mathematica ContinuedFractionK[f, g, {k, kmin, kmax}] evaluated
    bottom-up: f(kmin)/(g(kmin) + f(kmin+1)/(g(kmin+1) + ... + f(kmax)/g(kmax))).
    (Indexing verified against Mathematica: CFK[1,1,{j,3,7}] = 5/8.)
    Empty range (kmax < kmin) returns 0, matching Mathematica."""
    if kmax < kmin:
        return mp.mpf(0)
    result = f(kmax) / g(kmax)
    for k in range(kmax - 1, kmin - 1, -1):
        result = f(k) / (g(k) + result)
    return result


class MSTRecurrence:
    """alpha_nu, beta_nu, gamma_nu and R/L continued fractions (KerrMSTNu.m)."""

    def __init__(self, a, omega, lam, s=S_SPIN, m=M_MODE):
        self.a = mp.mpf(str(a))
        self.omega = _mpc(omega)
        self.lam = _mpc(lam)
        self.s = s
        self.m = m
        self.eps = 2 * self.omega
        self.kappa = mp.sqrt(1 - self.a ** 2)
        self.tau = (self.eps - m * self.a) / self.kappa
        self.eps_p = (self.eps + self.tau) / 2

    def alpha(self, nu, n):
        e, k, t, s = self.eps, self.kappa, self.tau, self.s
        return (1j * e * k * (n + nu + 1 + s + 1j * e) * (n + nu + 1 + s - 1j * e)
                * (n + nu + 1 + 1j * t) / ((n + nu + 1) * (2 * n + 2 * nu + 3)))

    def beta(self, nu, n):
        e, s, m, a, lam = self.eps, self.s, self.m, self.a, self.lam
        return (-lam - s * (s + 1) + (n + nu) * (n + nu + 1) + e ** 2
                + e * (e - m * a)
                + e * (e - m * a) * (s ** 2 + e ** 2) / ((n + nu) * (n + nu + 1)))

    def gamma(self, nu, n):
        e, k, t, s = self.eps, self.kappa, self.tau, self.s
        return (-1j * e * k * (n + nu - s + 1j * e) * (n + nu - s - 1j * e)
                * (n + nu - 1j * t) / ((n + nu) * (2 * n + 2 * nu - 1)))

    def R(self, nu, n, Nfrac=25):
        return -self.gamma(nu, n) / (self.beta(nu, n) + cfk(
            lambda j: -self.alpha(nu, j) * self.gamma(nu, j + 1),
            lambda j: self.beta(nu, j + 1), n, Nfrac - n))

    def L(self, nu, n, Nfrac=25):
        return -self.alpha(nu, n) / (self.beta(nu, n) + cfk(
            lambda k: -self.alpha(nu, -k - 1) * self.gamma(nu, -k),
            lambda k: self.beta(nu, -k - 1), -n, Nfrac - n))

    def cf_equation(self, nu, n0=-1, Nfrac=25):
        return (self.beta(nu, n0) + self.alpha(nu, n0) * self.R(nu, n0 + 1, Nfrac)
                + self.gamma(nu, n0) * self.L(nu, n0 - 1, Nfrac))

    def crosscheck(self, nu, n0=-1, Nfrac=25):
        return self.R(nu, n0, Nfrac) * self.L(nu, n0 - 1, Nfrac) - 1

    def fn_coeffs(self, nu, nf=15, Nfrac=25):
        """f_n for n = -nf..nf, f_0 = 1 (package fnBuildUp/fnBuildDown)."""
        f = {0: mp.mpc(1)}
        for p in range(1, nf + 1):
            f[p] = f[p - 1] * self.R(nu, p, Nfrac)
        for p in range(1, nf + 1):
            f[-p] = f[-(p - 1)] * self.L(nu, -p, Nfrac)
        return f

    # ------------------------------------------------------------ Knu
    def Knu(self, nu, r=-1, nf=15, Nfrac=25, ftab=None):
        if ftab is None:
            ftab = self.fn_coeffs(nu, nf, Nfrac)
        e, k, t, ep, s = self.eps, self.kappa, self.tau, self.eps_p, self.s
        sum1 = mp.mpc(0)
        for n in range(-nf, r + 1):
            sum1 += ((-1) ** n * mp.rf(nu + 1 + s - 1j * e, n)
                     / (mp.factorial(r - n) * mp.rf(r + 2 * nu + 2, n)
                        * mp.rf(nu + 1 - s + 1j * e, n)) * ftab[n])
        sum2 = mp.mpc(0)
        for n in range(r, nf + 1):
            sum2 += ((-1) ** n * mp.gamma(n + r + 2 * nu + 1)
                     * mp.gamma(n + nu + 1 + s + 1j * e)
                     * mp.gamma(n + nu + 1 + 1j * t)
                     / (mp.factorial(n - r) * mp.gamma(n + nu + 1 - s - 1j * e)
                        * mp.gamma(n + nu + 1 - 1j * t)) * ftab[n])
        pref = (mp.e ** (1j * e * k) * (2 * e * k) ** (s - nu - r) * 2 ** (-s)
                * (1j) ** r * mp.gamma(1 - s - 2j * ep) * mp.gamma(r + 2 * nu + 2)
                / (mp.gamma(r + nu + 1 - s + 1j * e) * mp.gamma(r + nu + 1 + 1j * t)
                   * mp.gamma(r + nu + 1 + s + 1j * e)))
        return pref * sum2 / sum1

    # ------------------------------------------------------------ amplitudes
    def AnuP(self, nu, ftab):
        e, s = self.eps, self.s
        return (mp.e ** (-mp.pi * e / 2) * mp.e ** (1j * mp.pi * (nu + 1 - s) / 2)
                * 2 ** (-1 + s - 1j * e) * mp.gamma(nu + 1 - s + 1j * e)
                / mp.gamma(nu + 1 + s - 1j * e) * mp.fsum(ftab.values()))

    def AnuM(self, nu, ftab, nf=15):
        e, s = self.eps, self.s
        tot = mp.mpc(0)
        for n in range(-nf, nf + 1):
            tot += ((-1) ** n * mp.rf(nu + 1 + s - 1j * e, n)
                    / mp.rf(nu + 1 - s + 1j * e, n) * ftab[n])
        return (2 ** (-1 - s + 1j * e) * mp.e ** (-1j * mp.pi * (nu + 1 + s) / 2)
                * mp.e ** (-mp.pi * e / 2) * tot)

    def Btrans(self, nu, nf=15, Nfrac=25):
        ftab = self.fn_coeffs(nu, nf, Nfrac)
        e, k, ep, s = self.eps, self.kappa, self.eps_p, self.s
        return ((e * k / self.omega) ** (2 * s)
                * mp.e ** (1j * k * ep * (1 + 2 * mp.log(k) / (1 + k)))
                * mp.fsum(ftab.values()))

    def Binc(self, nu, r=-1, nf=15, Nfrac=25):
        e, s = self.eps, self.s
        ftab = self.fn_coeffs(nu, nf, Nfrac)
        knu = self.Knu(nu, r, nf, Nfrac, ftab)
        knu_m = self.Knu(-nu - 1, r, nf, Nfrac)
        bw = (knu - 1j * mp.e ** (-1j * mp.pi * nu)
              * mp.sin(mp.pi * (nu - s + 1j * e)) / mp.sin(mp.pi * (nu + s - 1j * e))
              * knu_m)
        return (self.omega ** -1 * bw * self.AnuP(nu, ftab)
                * mp.e ** (-1j * (e * mp.log(e) - (1 - self.kappa) * e / 2)))

    def Bref(self, nu, r=-1, nf=15, Nfrac=25):
        e, s = self.eps, self.s
        ftab = self.fn_coeffs(nu, nf, Nfrac)
        knu = self.Knu(nu, r, nf, Nfrac, ftab)
        knu_m = self.Knu(-nu - 1, r, nf, Nfrac)
        bw = knu + 1j * mp.e ** (1j * mp.pi * nu) * knu_m
        nmax = nf
        return (self.omega ** (-1 - 2 * s) * bw * self.AnuM(nu, ftab, nmax)
                * mp.e ** (1j * (e * mp.log(e) - (1 - self.kappa) * e / 2)))


# ------------------------------------------------------------ lambda(omega)
def lambda_of_omega(a, omega, A_guess, s=S_SPIN, m=M_MODE):
    """Teukolsky lambda at arbitrary (complex) omega via qnm.angular:
    separation constant A closest to A_guess, then A - 2amw + (aw)^2."""
    from qnm import angular
    A, _ = angular.C_and_sep_const_closest(complex(A_guess), s,
                                           complex(a * omega), m, 20)
    A = _mpc(A)
    om = _mpc(omega)
    lam = A - 2 * mp.mpf(str(a)) * m * om + (mp.mpf(str(a)) * om) ** 2
    return A, lam


def find_nu_at(a, omega, lam, seed, s=S_SPIN, m=M_MODE):
    rec = MSTRecurrence(a, omega, lam, s, m)

    def f(nu):
        try:
            return rec.cf_equation(nu)
        except (ZeroDivisionError, ValueError, OverflowError):
            return mp.mpc("1e30")

    root = mp.findroot(f, _mpc(seed), tol=mp.mpf("1e-35"), maxsteps=100)
    return root, rec


def _find_root_robust(a, omega, lam, seeds, near):
    """First non-spurious root from the seed list, preferring closeness to
    `near` (previous continuation point). Spurious roots are the exact
    integer/half-integer real roots of the CF equation (poles of the
    recurrence coefficients) — they satisfy F(nu)=0 trivially and must be
    rejected explicitly."""
    best = None
    for sd in seeds:
        try:
            root, _ = find_nu_at(a, omega, lam, sd)
        except Exception:
            continue
        if _is_spurious_nu(root):
            continue
        if best is None or abs(root - near) < abs(best - near):
            best = root
        if abs(root - near) < mp.mpf("0.35"):
            return root
    if best is None or abs(best - near) >= mp.mpf("0.35"):
        # No nearby physical root from any seed: caller should subdivide
        # the continuation step rather than accept a distant branch.
        raise RuntimeError("no nearby non-spurious nu root found")
    return best


def _continue_pair(a1, om1, nu1, A1, a2, om2, depth=0):
    """Advance nu from (a1, om1) to (a2, om2); subdivides on failure.
    Returns (nu2, A2, lam2)."""
    def _seeds(base):
        return [base] + [base + mp.mpc(dx, dy) for dx, dy in
                         [("0.07", "0.07"), ("-0.07", "0.07"), ("0.07", "-0.07"),
                          ("-0.07", "-0.07"), ("0", "0.2"), ("0", "-0.2"),
                          ("0.15", "0"), ("-0.15", "0"), ("0", "0.35"),
                          ("0", "-0.35")]]
    A2, lam2 = lambda_of_omega(a2, om2, complex(A1))
    try:
        nu2 = _find_root_robust(a2, om2, lam2, _seeds(nu1), near=nu1)
        return nu2, A2, lam2
    except RuntimeError:
        if depth >= 6:
            raise
        a_mid = (mp.mpf(str(a1)) + mp.mpf(str(a2))) / 2
        om_mid = (_mpc(om1) + _mpc(om2)) / 2
        nu_mid, A_mid, _ = _continue_pair(a1, om1, nu1, A1,
                                          float(a_mid), om_mid, depth + 1)
        return _continue_pair(float(a_mid), om_mid, nu_mid, A_mid,
                              a2, om2, depth + 1)


def find_nu_via_midspin(a_target, omega_target, A_target, a_mid=0.7,
                        n_spin_steps=25):
    """Fallback nu path: omega-continuation at a_mid (well-behaved region),
    then spin continuation a_mid -> a_target at fixed omega_target.
    Used when the direct fixed-a omega path loses the branch (a=0.8,n=1)."""
    om_t = _mpc(omega_target)
    nu, _diag = find_nu_continuation(a_mid, om_t)
    A_mid, _lam = lambda_of_omega(a_mid, om_t, complex(A_target))
    A_prev = A_mid
    lam_k = _lam
    for k in range(1, n_spin_steps + 1):
        a_from = a_mid + (float(a_target) - a_mid) * (k - 1) / n_spin_steps
        a_to = a_mid + (float(a_target) - a_mid) * k / n_spin_steps
        nu, A_prev, lam_k = _continue_pair(a_from, om_t, nu, A_prev,
                                           a_to, om_t)
    rec = MSTRecurrence(a_target, om_t, lam_k)
    diag = {"residual": abs(rec.cf_equation(nu)),
            "crosscheck": abs(rec.crosscheck(nu)),
            "max_step_jump": mp.mpf(0), "n_steps": n_spin_steps,
            "via_midspin_from": a_mid,
            "A_final_minus_Aqnm": abs(A_prev - _mpc(A_target))}
    return nu, diag


def find_nu_continuation(a, omega_target, n_steps=100, verbose=False):
    """nu(omega_target) by continuation from omega0=0.01 (seed nu=-2, the
    omega->0 root of the n0=-1 CF equation on the thesis branch).
    Returns (nu, diagnostics dict)."""
    a_mp = mp.mpf(str(a))
    om_t = _mpc(omega_target)
    om0 = mp.mpc("0.01", 0)
    A_prev, lam = lambda_of_omega(a, om0, 4.0 + 0j)
    # seed near (not on) the omega->0 root nu=-2: beta(nu,2) has a pole
    # exactly at nu=-2
    nu0_seed = mp.mpc(-2.02, 0.03)
    nu = _find_root_robust(a, om0, lam,
                           [nu0_seed + mp.mpc(dx, dy) for dx, dy in
                            [(0, 0), (0.1, 0.1), (-0.1, 0.1), (0.1, -0.1),
                             (-0.1, -0.1), (0, 0.25), (0, -0.25)]],
                           near=nu0_seed)
    if verbose:
        print(f"  start omega={mp.nstr(om0, 6)} nu={mp.nstr(nu, 10)}")
    def _seeds(nu_from, pred=None):
        base = [nu_from] if pred is None else [pred, nu_from]
        return base + [nu_from + mp.mpc(dx, dy) for dx, dy in
                       [("0.07", "0.07"), ("-0.07", "0.07"), ("0.07", "-0.07"),
                        ("-0.07", "-0.07"), ("0", "0.2"), ("0", "-0.2"),
                        ("0.15", "0"), ("-0.15", "0"), ("0", "0.35"),
                        ("0", "-0.35")]]

    def _advance(om_from, nu_from, A_from, om_to, depth=0):
        """One continuation segment; subdivides on failure (depth<=6)."""
        A_to, lam_to = lambda_of_omega(a, om_to, complex(A_from))
        try:
            nu_to = _find_root_robust(a, om_to, lam_to,
                                      _seeds(nu_from), near=nu_from)
            return nu_to, A_to, lam_to
        except RuntimeError:
            if depth >= 6:
                raise
            om_mid = (om_from + om_to) / 2
            nu_mid, A_mid, _ = _advance(om_from, nu_from, A_from,
                                        om_mid, depth + 1)
            return _advance(om_mid, nu_mid, A_mid, om_to, depth + 1)

    nu_prev2 = None
    max_jump = mp.mpf(0)
    lam_k = lam
    for k in range(1, n_steps + 1):
        om_k = om0 + (om_t - om0) * k / n_steps
        om_prev = om0 + (om_t - om0) * (k - 1) / n_steps
        nu_new, A_prev, lam_k = _advance(om_prev, nu, A_prev, om_k)
        jump = abs(nu_new - nu)
        max_jump = max(max_jump, jump)
        if verbose:
            print(f"  step {k}/{n_steps}: omega={mp.nstr(om_k, 8)} "
                  f"nu={mp.nstr(nu_new, 10)} jump={mp.nstr(jump, 3)}")
        if jump > mp.mpf("0.5"):
            raise RuntimeError(
                f"nu continuation jump {jump} at step {k} — branch lost; "
                f"increase n_steps")
        nu_prev2, nu = nu, nu_new
    rec = MSTRecurrence(a, om_t, lam_k)
    diag = {"residual": abs(rec.cf_equation(nu)),
            "crosscheck": abs(rec.crosscheck(nu)),
            "max_step_jump": max_jump, "n_steps": n_steps}
    return nu, diag


def _is_spurious_nu(nu):
    # Spurious roots converge to the pole locations essentially exactly
    # (dist < 1e-12 at dps=50); the true root near omega=0 sits ~2e-4 from
    # nu=-2, so the threshold must be << 1e-3. (The Mathematica driver used
    # 0.01 because it only ever tested roots at the target QNM omega,
    # where Im(nu) ~ 0.4-1.0 for the physical branch.)
    return abs(mp.im(nu)) < mp.mpf("1e-6") and \
        abs(mp.re(nu) - mp.nint(2 * mp.re(nu)) / 2) < mp.mpf("1e-6")


# ------------------------------------------------------------ E factors
def phase_correct_inc(a, omega):
    kappa = mp.sqrt(1 - mp.mpf(str(a)) ** 2)
    return mp.e ** (-1j * (1 - kappa) * (2 * _mpc(omega)) / 2) / 2


def phase_correct_ref(a, s, omega):
    kappa = mp.sqrt(1 - mp.mpf(str(a)) ** 2)
    return 2 ** (-1 - 2 * s) * mp.e ** (1j * (1 - kappa) * (2 * _mpc(omega)) / 2)


def excitation_factors(a, omega, A_qnm, h=mp.mpf("1e-9"), nf=15, Nfrac=25,
                       n_steps=100, nu=None, verbose=False):
    """E^(ZB) and E^(O) at (a, omega) — pure-Python thesis Eq. 47/48.

    omega, A_qnm: QNM frequency and separation constant (M=1 units) from
    the `qnm` package. If nu is given it is used directly (seeded mode);
    otherwise nu is found by continuation from omega=0.01.
    Returns dict with nu, E_ZB, E_O, Binc(omega) (~0 at a QNM), diagnostics.
    """
    om = _mpc(omega)
    A_q = _mpc(A_qnm)
    a_mp = mp.mpf(str(a))
    lam = A_q - 2 * a_mp * M_MODE * om + (a_mp * om) ** 2
    diag = {}
    if nu is None:
        # Direct fixed-a omega continuation is robust for a<=0.75; at higher
        # spin the (a=0.8, n=1) path loses the branch mid-way, so go via
        # a=0.7 + spin continuation there (and vice versa as fallback).
        try:
            if float(a) >= 0.78:
                nu, diag = find_nu_via_midspin(a, om, A_q)
            else:
                nu, diag = find_nu_continuation(a, om, n_steps=n_steps,
                                                verbose=verbose)
        except RuntimeError:
            if float(a) >= 0.78:
                nu, diag = find_nu_continuation(a, om, n_steps=n_steps,
                                                verbose=verbose)
            else:
                nu, diag = find_nu_via_midspin(a, om, A_q, a_mid=0.6)
    nu = _mpc(nu)
    # shifted point: lambda(omega+h) via qnm.angular seeded at A_qnm
    om_h = om + h
    A_h, lam_h = lambda_of_omega(a, om_h, complex(A_qnm))
    nu_h, _ = find_nu_at(a, om_h, lam_h, nu)
    if _is_spurious_nu(nu_h):
        raise RuntimeError(f"spurious nu(omega+h)={nu_h}")
    rec = MSTRecurrence(a, om, lam)
    rec_h = MSTRecurrence(a, om_h, lam_h)
    binc = rec.Binc(nu, nf=nf, Nfrac=Nfrac)
    bref = rec.Bref(nu, nf=nf, Nfrac=Nfrac)
    binc_h = rec_h.Binc(nu_h, nf=nf, Nfrac=Nfrac)
    dbinc = (binc_h - binc) / h
    pinc = phase_correct_inc(a, om)
    pref = phase_correct_ref(a, S_SPIN, om)
    e_zb = bref * pref / (pinc * 2 * om * dbinc)
    e_o = e_zb / ((2 * om) ** 2 * mp.e ** (2j * om * t_s_of(a)))
    diag.update({"nu_h": nu_h, "Binc_at_qnm": binc, "Bref_at_qnm": bref,
                 "h": h, "nf": nf, "Nfrac": Nfrac})
    return {"nu": nu, "E_ZB": e_zb, "E_O": e_o, **diag}


def qnm_omega_A(a, n, s=S_SPIN, l=L_MODE, m=M_MODE):
    """(omega, A) from the qnm package (M=1 units). n<=7 sequences are
    converged; n=8 ordinary-branch handling is separate (see stage-2 doc)."""
    import scipy.optimize  # noqa: F401  (monkeypatch target for qnm)
    try:
        import scipy.optimize.nonlin
        if not hasattr(scipy.optimize.nonlin, "NoConvergence"):
            scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence
    except Exception:
        pass
    import qnm
    ms = qnm.modes_cache(s=s, l=l, m=m, n=n)
    om, A, _C = ms(a=float(a))
    return complex(om), complex(A)
