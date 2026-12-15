#!/usr/bin/env python
"""Visual 6 (static) — Kerr light-ring barrier behind the (2,2) QNMs.

Thesis Eqs.(14)-(15) give the s=-2 radial Teukolsky equation in
Boyer-Lindquist r; in tortoise coordinate it becomes a Schroedinger-like
barrier problem. The s=-2 potential at the *complex* omega_220 is complex
and convention-dependent (radial-function rescaling), so this figure shows
the equivalent, unambiguous barrier picture (brief-sanctioned fallback):

Panel A: exact s=0 scalar tortoise barrier V_*(r) for (l,m)=(2,2),
  derived by transforming  Delta d/dr(Delta dR/dr) + [K^2 - Delta*lambda]R=0,
  K=(r^2+a^2)omega-am, to u=sqrt(r^2+a^2)R, dr*/dr=(r^2+a^2)/Delta.
  Closed form used below; verified: a=0, lambda=6 reproduces the known
  Schwarzschild scalar potential Delta/r^4 (6+2/r) exactly (symbolic check).
  Each curve is evaluated at its own scalar fundamental frequency
  Re omega_scal(a) with lambda=Re A_scal(a) from
  visuals/data/qnm_scalar_fundamental.csv (qnm s=0; see
  generate_scalar_cache_wsl.py). The a=0 gravitational Regge-Wheeler
  potential Delta/r^4 (6-6/r) is overlaid dashed for reference.
Panel B: exact equatorial photon radial function at the critical impact
  parameter b_c(a=0.6921)=3.580 M_f (prograde circular photon orbit,
  R=R'=0 at r_ph; formula verified numerically against R=R'=0).

Radii (M_f=1, a=0.6920852, prograde): r+ = 1+sqrt(1-a^2) = 1.722,
r_ph = 2[1+cos((2/3)arccos(-a))] = 2.028, r_ISCO (Bardeen) = 3.429.
Run:  python visuals/scripts/teukolsky_potential.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from _ringdown_style import (setup, style_ax, source, read_csv, VISUALS,  # noqa: E402
                             FRAMES, BG, TEXT, MUTED, CYAN, YELLOW, RED, PURPLE)

setup()
A_F = 0.6920851868170296
MF_W220 = 0.5291226866089598  # Re(M_f omega_220), qnm_omegas_0305.csv / cache

scal = {float(r["a"]): r for r in read_csv(VISUALS / "data" / "qnm_scalar_fundamental.csv")}


def v_scalar(r, a, omega, lam, m=2):
    """Tortoise scalar barrier V_*(r), M=1 units (see docstring derivation)."""
    D = r * r - 2 * r + a * a
    Dp = 2 * r - 2
    K = (r * r + a * a) * omega - a * m
    f = D / (r * r + a * a)
    q = -r / (r * r + a * a)                       # phi'/phi, phi=(r^2+a^2)^-1/2
    qp_q2 = (2 * r * r - a * a) / (r * r + a * a) ** 2   # phi''/phi
    Om2 = f * f * (K * K / (D * D) - lam / D + qp_q2 + (Dp / D) * q)
    return omega * omega - Om2


def radii(a):
    rp = 1 + np.sqrt(1 - a * a)
    rph = 2 * (1 + np.cos((2 / 3) * np.arccos(-a)))
    z1 = 1 + (1 - a * a) ** (1 / 3) * ((1 + a) ** (1 / 3) + (1 - a) ** (1 / 3))
    z2 = np.sqrt(3 * a * a + z1 * z1)
    risco = 3 + z2 - np.sqrt((3 - z1) * (3 + z1 + 2 * z2))  # prograde
    return rp, rph, risco


rp, rph, risco = radii(A_F)
print(f"a={A_F}: r+={rp:.4f} r_ph={rph:.4f} r_ISCO={risco:.4f} (M_f units)")

fig = plt.figure(figsize=(10, 6.2))
gs = fig.add_gridspec(1, 2, width_ratios=[1.55, 1.0], wspace=0.24,
                      left=0.07, right=0.975, top=0.86, bottom=0.12)
ax = fig.add_subplot(gs[0, 0])
ax_b = fig.add_subplot(gs[0, 1])
fig.suptitle("QNMs are light-ring leakage: waves trapped at the photon orbit slowly escape",
             fontsize=14.5, fontweight="bold", color=TEXT, x=0.07, ha="left")

peaks = {}
for a, col, lw, alpha, lab in [
        (0.0, MUTED, 1.6, 0.9, r"$a=0$ scalar ($s=0$)"),
        (A_F, CYAN, 3.0, 1.0, r"$a=0.6921$ scalar ($s=0$) — BBH:0305 remnant"),
        (0.9, PURPLE, 1.6, 0.9, r"$a=0.9$ scalar ($s=0$)")]:
    w_scal = float(scal[a]["Mf_omega_re"])
    lam = float(scal[a]["A_re"])
    r_lo = 1 + np.sqrt(max(0.0, 1 - a * a)) + 0.005
    r = np.linspace(r_lo, 10, 1600)
    V = v_scalar(r, a, w_scal, lam)
    i = int(np.argmax(V))
    peaks[a] = (r[i], V[i])
    ax.plot(r, V, color=col, lw=lw, alpha=alpha, label=lab)
    print(f"a={a}: scalar barrier peak V*={V[i]:.4f} at r={r[i]:.3f} M_f (w_scal={w_scal:.4f}, lam={lam:.3f})")

r_rw = np.linspace(2.005, 10, 800)
ax.plot(r_rw, (r_rw * r_rw - 2 * r_rw) / r_rw ** 4 * (6 - 6 / r_rw), color="white",
        lw=1.4, ls="--", label=r"$a=0$ gravitational Regge–Wheeler ($s=-2$)")

ax.axvspan(1.0, rp, color=RED, alpha=0.16)
ax.text((1.0 + rp) / 2, 0.32, "inside\nhorizon", color=RED, fontsize=10, ha="center", va="center")
for x, col, lab, ytxt in [(rp, RED, r"$r_+=1.72$", 0.76), (rph, YELLOW, r"$r_{\rm ph}=2.03$", 0.76),
                          (risco, PURPLE, r"$r_{\rm ISCO}=3.43$", 0.76)]:
    ax.axvline(x, color=col, ls="--", lw=1.3)
    ax.text(x + 0.07, ytxt, lab, color=col, fontsize=11, rotation=90, va="top",
            bbox=dict(boxstyle="round,pad=0.15", fc=BG, ec="none", alpha=0.75))
lvl = MF_W220 ** 2
ax.axhline(lvl, color=YELLOW, ls=":", lw=1.4)
ax.text(9.85, lvl + 0.012, r"$({\rm Re}\,M_f\omega_{220})^2=0.280$", color=YELLOW,
        fontsize=11, ha="right")
pk_r, pk_v = peaks[A_F]
ax.plot([pk_r], [pk_v], "o", color=CYAN, ms=8, mec="white", mew=1.0, zorder=6)
ax.annotate(f"barrier peak $V_*\\approx{pk_v:.2f}$ at $r\\approx{pk_r:.2f}M_f$\n"
            f"just outside the light ring $r_{{\\rm ph}}={rph:.2f}M_f$",
            xy=(pk_r, pk_v), xytext=(4.7, 0.34), color=CYAN, fontsize=11.5,
            arrowprops=dict(arrowstyle="->", color=CYAN, lw=1.3),
            bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec=CYAN, alpha=0.9))
ax.set_xlim(1, 10); ax.set_ylim(0, 0.78)
ax.set_xlabel(r"$r/M_f$")
ax.set_ylabel(r"$V_*(r)\ [M_f^{-2}]$  (tortoise barrier)")
style_ax(ax, r"Tortoise barrier $V_*(r)$, $(l,m)=(2,2)$")
ax.legend(loc="upper right", framealpha=0.9, facecolor=BG, fontsize=10)
# (thesis Eq.14–15 explanation is placed in panel B's empty lower-right)

# --- Panel B: photon radial function at b_c ---
def xi_circ(r, a):
    s = np.sqrt(r)
    return (r * r - 2 * a * s + a * a) / (r * s - 2 * s + a)

bc = float(xi_circ(np.array([rph]), A_F)[0])
r_b = np.linspace(rp + 0.005, 10, 1600)
D_b = r_b * r_b - 2 * r_b + A_F * A_F
Rtilde = ((r_b * r_b + A_F * A_F) - A_F * bc) ** 2 - D_b * (bc - A_F) ** 2
ax_b.plot(r_b, Rtilde / r_b ** 4, color=YELLOW, lw=2.4)
ax_b.axvline(rph, color=YELLOW, ls="--", lw=1.3)
ax_b.axvspan(1.0, rp, color=RED, alpha=0.16)
ax_b.plot([rph], [0.0], "o", color=YELLOW, ms=9, mec="white", mew=1.0, zorder=6)
ax_b.annotate(f"double root at $r_{{\\rm ph}}={rph:.2f}M_f$\n$b_c={bc:.2f}M_f$ (prograde)",
              xy=(rph, 0.0), xytext=(3.4, 0.42), color=YELLOW, fontsize=11.5,
              arrowprops=dict(arrowstyle="->", color=YELLOW, lw=1.3),
              bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec=YELLOW, alpha=0.9))
ax_b.set_xlim(1, 10); ax_b.set_ylim(-0.06, 1.08)
ax_b.set_xlabel(r"$r/M_f$")
ax_b.set_ylabel(r"$\tilde{R}(r;b_c)/r^4$  (dimensionless)")
style_ax(ax_b, r"Photon function at $b=b_c$")
ax_b.text(9.85, 1.02, r"$\tilde{R}/E^2=(r^2{+}a^2{-}ab)^2-\Delta(b{-}a)^2$" "\n"
          r"$\tilde{R}=\tilde{R}'=0$ at $r_{\rm ph}$", color=MUTED, fontsize=10.5,
          ha="right", va="top",
          bbox=dict(boxstyle="round,pad=0.3", fc=BG, ec="none", alpha=0.85))
ax_b.text(9.85, 0.05,
          "Thesis Eqs.(14)–(15): $s=-2$ barrier in $r$.\n"
          "Its tortoise form is the gravitational\n"
          "analogue of the $s=0$ curves (left): spin\n"
          "terms shift height, not the light-ring\n"
          "leakage picture. Dashed $a=0$ RW (left)\n"
          "shows the $s=-2$ height at zero spin.",
          fontsize=10, color=MUTED, ha="right", va="bottom",
          bbox=dict(boxstyle="round,pad=0.35", fc=BG, ec=MUTED, alpha=0.9))
source(fig)

out = VISUALS / "teukolsky_potential.png"
fig.savefig(out, dpi=200)
fig.savefig(FRAMES / "teukolsky_potential.png", dpi=100)
print("saved", out, f"({out.stat().st_size/1e6:.2f} MB)")
