# Formatting / Presentation Audit — ringdown website

Scope read in full: `index.html`, `css/style.css`, `css/animations.css`,
`js/core.js`, `js/charts.js`, `js/gallery.js`, `js/lightbox.js`,
`hero/blackhole.js` (presentation aspects only). Link/asset existence was
checked against the files on disk and against serving from `website/` as root
(the documented mode, `index.html:433-435`). No files were edited for this audit.

Severity key: **visible defect** = user-visible breakage or inaccessible
content in a real viewport/medium · **minor polish** = visible inconsistency
or degraded presentation that still works · **nit** = small/conditional.

Counts: **7 visible defects · 14 minor polish · 7 nits = 28 issues.**

---

## 1. Display equation (`.eq`, overtone section)

### Issue 8 — minor polish · Equation box and text are not centred
- Location: `css/style.css:473-488`; markup `index.html:156-158`.
- Evidence: `.eq{max-width:46rem;margin:1.75rem 0;…white-space:nowrap}` — no
  `margin-inline:auto`, no `text-align:center`. The box left-aligns with the
  46rem text column (`.section p{max-width:46rem}`, `style.css:428-431`)
  instead of sitting centred in the 1100px container, and the formula starts
  at the left padding edge.
- Fix:
  ```css
  .eq{margin:1.75rem auto;text-align:center}
  ```
  Keep `overflow-x:auto`, but verify at 320px: with `nowrap`, centred
  overflowing text can clip its left end in some engines — if that happens,
  drop `text-align:center` under 480px (box still centred by the auto margins).

### Checked, no issue — Σ stack, overflow, mobile fit
- Stack is correct: `.sum-stack{display:inline-flex;flex-direction:column}`
  (`style.css:491-499`) with upper `N`, symbol, lower `n=0` in DOM order
  (`index.html:157`); limits are 0.58em, symbol 1.3em (`:501-517`). The
  exponent subscripts are deliberately corrected (`.eq .exp-sup sub{
  font-size:.82em}`, `:526-529`) so `ωn(t−t0)` does not collapse.
- Overflow is contained: `overflow-x:auto` on the box (`:477`) means worst
  case is box-internal scrolling, never page overflow. Mobile font reduction
  (`:901-904`, 1.08rem) makes the single-line formula very likely to fit even
  at 320px. One caution only: there is no visual scroll affordance (no fade/
  shadow) if a wider font stack ever overflows.

## 2. Slider label rows

### Issue 9 — minor polish · Value pill can wrap onto its own line
- Location: `css/style.css:327-361` (`.control label{flex-wrap:wrap;…}`).
- The pill belongs beside the label (by design, see comment `:341-345`), but
  `flex-wrap:wrap` lets it drop to a second line in narrow columns — e.g. the
  long `Include tones up to n = N` label (`index.html:174`) in the stacked
  hero grid at ≤900px (`style.css:830-838`), aligned centre with the wrapped
  text block, where the association reads weakly.
- Fix:
  ```css
  .control label{flex-wrap:nowrap;align-items:flex-start}
  .control-label{flex:1 1 auto;min-width:0}
  .control-value{flex:0 0 auto}
  ```

### Issue 11 — minor polish · QNM spin pill value disagrees with slider and prose
- Location: `index.html:258-259` (`value="0.692085"`, pill `0.692085`,
  `step="0.01"`); `js/charts.js:644,873` (`toFixed(3)`).
- Three mismatches: (a) `step="0.01"` snaps the initial `0.692085` to 0.69 on
  load; (b) JS then rewrites the pill to `0.690`, while the prose/stat card
  say `0.692085` (`index.html:130-140,251`); (c) 3-decimal display is finer
  than the 0.01 step allows the user to set.
- Fix: align step and display:
  ```html
  <input id="qnm-spin" … step="0.001" value="0.692085">
  ```
  `js/charts.js:644,873`: `spin.toFixed(3)` (already 3dp — keep, now reachable).

### Checked, no issue — label structure, χf/t0 fragments, units
- All six static rows wrap label text in one `.control-label` span
  (`index.html:60,64,68,174,178,258`), so flex does **not** split bare text
  nodes away from the pill — `χ<sub>f</sub>` / `t<sub>0</sub>` stay inside
  `.math-var{white-space:nowrap}` (`style.css:466-471`). The injected hero
  Quality label does the same (`hero/blackhole.js:886-889`).
- Units sit inside the pill, consistently: `18°`, `1.00×`, `0 M`
  (`index.html:64,68,178-179`); dimensionless values correctly have none.

## 3. Typography / spacing / tables

### Issue 10 — minor polish · Inline maths styling is inconsistent and split
- `.math-var` (serif italic, `style.css:466-471`) is applied only patchily.
  Bare sans-serif maths remains at e.g. `index.html:162` (`χf = 0.692085`),
  `:205-206` (`tpeak` wrapped but `+ 90M` and `(a = 0.6921)` bare), `:213`
  (`|Δh22|`), `:242,248-251` (`τn`, `Mfωn`, `χf`), `:280-285` (`t0`, `|Cn|/…`),
  `:397-398`. The hero spin label is plain `Spin χ` (`:60`) while the QNM
  label is serif-italic `χf` (`:258`).
- Expressions are also split across styled/unstyled fragments that can break
  mid-formula: `M(t0,N)` is three pieces (`:197-200` — only `M` and `N` are
  `.math-var`), so a line break can strand `M` from `(t0, …)`.
- Fix: wrap each whole expression in one span, e.g.
  `<span class="math-var">M(t<sub>0</sub>,<span class="sum-index">N</span>)</span>`
  and `<span class="math-var">χ</span>` for `:60` if hero spin intentionally
  has no `f` subscript.

### Issue 12 — minor polish · Lede is indistinguishable from body text on mobile
- Location: `css/style.css:437-440` vs body `:48-49`.
- `.section-lede{font-size:clamp(1.08rem,1.6vw,1.2rem)}` — at ≤720px the
  1.6vw term loses, giving 1.08rem vs body 1.0625rem (≈0.3px). The lede/body
  hierarchy the desktop clamp provides disappears exactly where sections
  stack. Colour is identical too (both `--ink-soft`, `:428-431`).
- Fix: `@media (max-width:720px){.section-lede{font-size:1.18rem}}`
  (or raise the clamp minimum to 1.15rem).

### Issue 13 — minor polish · Static factor-table caption scrolls sideways with the table
- Location: `css/style.css:655-671`; markup `index.html:291-294`.
- `.factor-table{min-width:560px}` (520px ≤720px, `:906-909`) inside
  `.table-wrap{overflow-x:auto}`: the `<caption>` is part of that 520px-wide
  table, so on a 360px phone the caption's line-ends are off-screen until the
  reader scrolls the table sideways.
- Fix: move the sentence out of `<caption>` into a `<p class="chart-caption">`
  above `.table-wrap`, leaving a short caption (`Amplitude ratios, n = 0
  normalised`) inside the table.

### Issue 22 — nit · Stats row is full-width single-column at ≤720px (safe, profligate)
- Location: `css/style.css:882-884` (`.stats-row{grid-template-columns:1fr}`)
  over the base `auto-fit minmax(170px,1fr)` (`:607-614`).
- Five full-width cards (~110px each) stack into ~550px of section height on
  phones. Nothing overflows — the long `0.692085` number fits its card — it is
  simply wasteful next to the otherwise fluid grids.
- Fix: `@media (min-width:481px) and (max-width:720px){.stats-row{grid-template-columns:repeat(2,1fr)}}` (keep 1 column under 481px).

### Checked, no issue — headings, kickers, sub/sup line-height, stat numbers
- Hierarchy is clean: one `h1` (`index.html:39`), numbered `.section-kicker`
  + `h2` per section, `h3` only in data/paper cards. Kicker/eyebrow/controls
  titles share the mono-uppercase-letterspaced pattern (`style.css:209-217,
  310-318,400-408`).
- `sub,sup{line-height:0}` with tuned `vertical-align` (`style.css:450-464`)
  successfully stops sub/sup-heavy inline maths inflating line boxes in body,
  labels and stat cards. `writing-mode` n/a. Stat-card colours are redundant
  with text labels, not colour-only encoding.
- Stat row itself is safe (Issue 22 is only about mobile profligacy).

## 4. Layout risks

### Issue 1 — visible defect · Mobile nav is taller than `--nav-height`; anchors hide under it
- Location: `css/style.css:841-863` (`--nav-height:104px` at ≤720px, column
  nav, `flex-wrap:wrap` links `:144-152`); `scroll-padding-top` `:38-41`.
- At 360px the 8 links (≈560px of pills) need 2 rows: brand (~34px) + gap +
  2×~34px link rows + padding ≈ 127px > the 104px the variable promises, and
  `scroll-padding-top` is only `104+16=120px` — section kickers land ~7-25px
  under the sticky bar. The same wrap can occur at 721-~780px where the nav
  is still a row (`min-height:64px`, padding budget 80px).
- Fix (predictable single link row, scrollable):
  ```css
  @media (max-width:900px){ .nav-inner{flex-direction:column;justify-content:center;gap:.35rem;padding:.6rem 0} }
  @media (max-width:720px){
    .nav-links{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scrollbar-width:none}
    .nav-links::-webkit-scrollbar{display:none}
  }
  ```
  Then re-measure `--nav-height` at 320/360px (brand + one link row ≈ 93px).

### Issue 3 — visible defect · Hero text contrast over the bright disk
- Location: `css/style.css:189-197` (`.hero-overlay`), `:209-217` (eyebrow),
  `:219-251` (h1/subtitle/thesis).
- The radial overlay is `transparent 0%` at 50%/38% — exactly where the
  centred disk/photon ring renders brightest. `h1`/`hero-subtitle`/`hero-thesis`
  have protective `text-shadow`, but `.eyebrow` (sky `#56b4e9`, small mono)
  has none, and `h1 em` is orange `--accent-2` (`:231-234`) — both can sit on
  amber/white disk pixels at the default framing and after tilt-drag.
- Fix: add a left-weighted dark layer under the existing gradients and shadow
  the eyebrow:
  ```css
  .hero-overlay{background:
    linear-gradient(90deg,rgba(10,17,32,.62) 0%,rgba(10,17,32,.34) 48%,rgba(10,17,32,.10) 78%),
    radial-gradient(…existing…), linear-gradient(…existing…)}
  .eyebrow{text-shadow:0 1px 10px rgba(10,17,32,.9)}
  ```

### Issue 5 — visible defect · Papers grid inline `minmax(300px,…)` overrides the mobile 1-column rule
- Location: `js/gallery.js:104-106` (inline styles) vs `css/style.css:890-893`.
- Inline `grid-template-columns:repeat(auto-fill,minmax(300px,1fr))` beats the
  stylesheet's ≤720px `1fr` (no `!important` for papers). At ≤~340px viewport
  (container ≈300px) the 300px track overflows the container/page. The gallery
  twin (`gallery.js:61-63`) is only rescued because `animations.css:8-11`
  re-declares it with `!important`.
- Fix: delete the inline grid styles in `renderPapers`/`renderMedia` and let
  the classes in `style.css:706-711,738-743` rule; belt-and-braces:
  `@media (max-width:720px){#papers-grid{grid-template-columns:1fr !important}}`

### Issue 4 — visible defect · Lightbox media overflows its wrap on small screens; controls pushed below the fold
- Location: `css/animations.css:175-184` (`.rd-lightbox-media{max-width:92vw;
  max-height:84vh}`), `:162-173` (flex row with 2 nav buttons), `:94-111`
  (dialog `max-height:96vh;overflow-y:auto`), mobile `:283-307`.
- At 360px the media wrap is only ~230px (96vw dialog − padding − two 2.25rem
  nav buttons − gaps), but the image may size up to 92vw/84vh: it overflows
  the wrap (dialog gains horizontal scroll/clipping). Even when it fits,
  84vh of media + topbar/text leaves Play/Restart/hint below the fold inside
  the scrolling dialog.
- Fix:
  ```css
  .rd-lightbox-media{max-width:100%;max-height:min(84vh,62dvh)}
  @media (max-width:720px){
    .rd-lightbox-media{max-height:56dvh}
    .rd-lightbox{max-height:96dvh}
  }
  ```

### Issue 14 — minor polish · Charts at mobile size: fixed tick counts and occluding panels
- Location: `css/style.css:554-565,895-899` (420/440px → 280px); `js/charts.js:422,531,663`.
- Tick targets are width-blind (`linearTicks(-10,90,10)`, mismatch `…,9`),
  so at ~290px canvas width x-labels collide. Always-drawn panels occlude
  data: QNM readout panel (`charts.js:723-729`, min 170px wide) covers the
  lower-left of a ~210px plot box; the mismatch hover panel is 9 lines×15px
  ≈147px inside a ~176px-high mobile plot (`:563-575`).
- Fix: `linearTicks(…, s.w<560?5:10)` in the three draw calls; cap panels:
  `Math.min(needed, box.w*0.55)` and skip the QNM panel's 4th (muted) line
  under 560px (`charts.js:721`).

### Issue 15 — minor polish · Gallery/paper card rules duplicated and conflicting; ragged heights
- Location: `css/style.css:717-758` vs `:1005-1094`; `animations.css:8-43`.
- Two competing definitions per card: `#papers-grid article{padding:1.3rem
  1.4rem;border-radius:var(--radius)}` (specificity 1-0-1) silently beats
  `.paper-card{padding:1rem 1.1rem;border-radius:14px}` (0-1-0) — so the
  later block is half-dead. Same for `#gallery-grid figure` vs `.gallery-card`.
  Grid definitions exist in three places (`style.css:708`,
  `gallery.js:62` inline, `animations.css:9 !important`).
- Heights: no `display:flex;flex-direction:column` equalisation, so captions/
  links end at ragged positions within stretched rows (`style.css:749-758,1018-1032`).
- Fix: delete the `#gallery-grid figure` / `#papers-grid article` blocks, keep
  one card definition each, and add:
  ```css
  .gallery-card,.paper-card{display:flex;flex-direction:column;height:100%}
  .paper-card a{margin-top:auto}
  #gallery-grid figcaption{margin-top:auto}
  ```

### Checked, no issue — hero shell, canvas heights, gallery grid (desktop)
- `.hero{min-height:calc(100svh - var(--nav-height))}` with ≤720px
  `min-height:0` (`style.css:170-178,865-868`) is sound; canvas is contained
  by `overflow:hidden` on `.hero` only. Fixed canvas heights don't clip text
  (labels are drawn inside the canvas). `.gallery-grid:empty{display:none}`
  (`:713-715`) correctly collapses the pre-JS gap.

## 5. Accessibility presentation

Measured contrast (WCAG relative luminance, computed for this audit):
`--muted #8fa3bd` on `--bg #0a1120` = **7.3:1** (6.99:1 on `--bg-2 #0d1628`,
≈6.6:1 composited on translucent cards) — passes AA for small text and AAA
on the base background. `--ink-soft` 10.9:1, `--sky` 8.2:1, `--accent-2`
9.2:1 on `--bg`. **Muted-text contrast is not a defect.**

### Issue 17 — minor polish · `.eq` aria-label is on a generic `<p>` (ignored)
- Location: `index.html:156`. Name computation for a plain paragraph without
  a role is prohibited/ignored, so AT reads the raw DOM order
  (`hN(t) = N Σ n=0 Cn e…`) instead of the intended sentence.
- Fix: `<p class="eq" role="img" aria-label="Equation: h sub N …">` (children
  become presentational, matching the canvas pattern used elsewhere).

### Issue 18 — minor polish · Interactive targets under 44px
- Nav pills ≈32-34px tall (`style.css:154-161,860-863`), scroll-cue link
  ≈38px (`:262-274`), lightbox close 2.5rem/40px and prev/next width
  2.25rem/36px on mobile (`animations.css:144-155,298-302`). All pass the
  24px AA floor, fail 44px target guidance.
- Fix: `.nav-links a{display:inline-flex;align-items:center;min-height:44px}` ·
  `.scroll-cue a{min-height:44px}` · `.rd-lightbox-close{width:44px;height:44px}` ·
  `.rd-lightbox-nav{min-width:44px}` (coordinate nav change with Issue 1's
  measured `--nav-height`).

### Issue 23 — nit · Gallery/lightbox alt text triplicates the title
- `js/gallery.js:77` sets `img.alt = item.title`; the figure already has
  `role=button` + `aria-label="Enlarge <title>"` (`:71-73`) and the visible
  `<strong class=gallery-title>` repeats it. Lightbox repeats the pattern:
  `dialog aria-label` + `img.alt` + `<h2>` all = title
  (`js/lightbox.js:114-116,249-250`).
- Fix: `img.alt=''` in both places (title is provided by the button's
  aria-label / the heading); caption+details text in the lightbox remains
  the descriptive content.

### Issue 24 — nit · `#ov-stats` live region announces on every slider tick
- `index.html:182` `aria-live="polite"` + `js/charts.js:876-877` updates
  `textContent` on every `input` event while dragging `#ov-n/#ov-t0`.
- Fix: remove `aria-live` (native range value is already announced; the stats
  text remains readable on demand), or debounce announcements to `change`.

### Checked, no issue — labels, focus, headings
- Present and good: skip link (`index.html:11`, `style.css:88-104`); every
  section `aria-labelledby` + labelled nav/controls group/canvas `role=img`
  descriptions (`index.html:16,33,56,171,222,255`); sliders all have
  `<label for>`; global `:focus-visible` sky outline (`style.css:58-62`)
  plus explicit gallery-card (`animations.css:25-29`) and lightbox
  (`:267-271`) states; lightbox focus trap/Esc/arrows/restore-focus
  (`lightbox.js:146-205`) — focus presentation is a strength here.
  (The dynamically-loaded `animations.css` focus rule for cards is covered by
  the global rule until it arrives — see Issue 26.)

## 6. Link integrity (served from `website/` root)

### Issue 2 — visible defect · `../references/bibliography.md` escapes the served root → 404
- Location: `index.html:373` (noscript papers note) and `:452` (footer).
- The file exists on disk one level above `website/`, but served from
  `website/` (the documented instruction, `:433-435` and both JS error
  messages) the browser normalises `/../references/…` to
  `/references/bibliography.md` under `website/`, which does not exist.
- Fix: copy it under the served root and repoint both hrefs:
  `website/references/bibliography.md`, `href="references/bibliography.md"`;
  verify `GET /references/bibliography.md → 200` from the `website/` server.

### Issue 27 — nit · External-link target/rel is inconsistent (not unsafe)
- Footer/data externals have no `target`/`rel` (`index.html:400,453-456`) —
  correct and safe in same-tab browsing (no opener exposure without
  `_blank`). Paper-card links use `target=_blank rel=noopener`
  (`js/gallery.js:132-133`) — missing `noreferrer` (referrer privacy only).
- Fix (pick one convention): add `target="_blank" rel="noopener noreferrer"`
  to `:400,453-456`, and `rel="noopener noreferrer"` at `gallery.js:133`.

### Checked, no issue — everything else resolves
- Styles/scripts: `css/style.css`, `hero/blackhole.js`, `js/core.js`,
  `js/charts.js`, `js/gallery.js` (`index.html:8,466-469`); dynamically loaded
  `css/animations.css` + `js/lightbox.js` (`gallery.js:155,177`) exist.
- Data fetches: all five `data/*.json` plus `media.json`/`papers.json` exist.
- Media: all 11 `data/media.json` srcs exist under `assets/` (6 animations/
  figure + 5 `figures-stage1/`), and all 5 lightbox poster PNGs that
  `lightbox.js:64-68` derives exist under `assets/posters/`.
- Anchors: `#main #top #story #overtones #mismatch #spectrum #factorization
  #gallery #papers #data` — every nav/brand/cue/footer href target exists.

## 7. JS-rendered content styling gaps

### Issue 6 — visible defect · `#mismatch-readout` does not exist in the page
- Location: `js/charts.js:555,576-581` writes to `el('mismatch-readout')`;
  no such id in `index.html`, and no CSS rule for it anywhere.
- The hover readout therefore exists only as canvas pixels for mouse users.
  Touch and keyboard users get no values at all (the canvas `aria-label`,
  `index.html:222`, is a static summary).
- Fix: add after `#mismatch-canvas`:
  ```html
  <p id="mismatch-readout" class="chart-caption" aria-live="polite"></p>
  ```
  plus `#mismatch-readout{min-height:1.35em}` (`.chart-caption` reuses
  `style.css:567-571`) to avoid layout shift when text appears. Pointermove
  already fires for touch drags (`charts.js:587-606`).

### Issue 16 — minor polish · Factorisation bars/table are inline-styled only; semantics lost in JS
- Location: `js/charts.js:742-840` (`renderFactorBars`), esp. fixed
  `width:16px` bars (`:795-798`), `width:60px` labels (`:811`), `height:280px`
  plot (`:771`), all via `cssText` with **no classes** — so no stylesheet or
  media query can ever reach them. On success it also does
  `host.innerHTML=''` (`:747`), destroying the styled, scoped static table
  (`.factor-table`, `style.css:659-702`) and its `<caption>`; the JS table's
  `<th>`s have no `scope` (`charts.js:822-825`).
- Fix: emit classes (`.factor-bars/.factor-legend/.factor-plot/.factor-table`)
  with rules in `style.css`; wrap the JS table in `.table-wrap`; set
  `th.scope='col'` (and first-cell `scope='row'`) when building rows; make
  bar/label widths fluid (`flex:1` groups) instead of 16px/60px.

### Issue 19 — minor polish · `#ov-stats` JS text loses subscript typography
- Static fallback uses `<sub>` (`index.html:182-186`); JS replaces it with
  flat `textContent` — `t0`, `|C_n|/|C_0|` (`js/charts.js:488-494`) — in the
  serif-italic site's main interactive readout.
- Fix (numbers-only interpolation, safe): use Unicode subscripts —
  `'t₀ = … |Cₙ|/|C₀| …'` — or build `<sub>` nodes; keep `textContent` if
  preferred for safety, just change the glyphs.

### Issue 20 — minor polish · Hero-injected Quality select and pause state have no CSS
- Location: `hero/blackhole.js:882-905` injects `.control.bh-quality-control`
  with a `<select id=bh-quality>`; `:865-866` toggles `.bh-paused`. Neither
  class, nor any `select`, has a rule in `style.css`/`animations.css` — the
  select renders with native light chrome inside the dark glass card, and
  the paused state is visible only via the button text change.
  (Presentation rule belongs in `style.css`; hero JS is owned elsewhere.)
- Fix in `style.css`:
  ```css
  .bh-quality-control select{background:var(--glass-bg);color:var(--ink);
    border:1px solid var(--border-strong);border-radius:999px;padding:.3rem .6rem;font:inherit}
  .bh-paused{filter:saturate(.6) brightness(.92)}
  ```

### Issue 21 — minor polish · `.charts-error` has a class but no stylesheet rule
- `js/charts.js:330-334` sets `className='charts-error'` then carries all
  styling inline (`cssText`). On screen it looks fine; theming/print cannot
  reach it (see also Issue 7). `.gallery-error/.papers-error` similarly have
  only a colour rule (`style.css:1095-1098`, Issue 25).
- Fix: move the inline block into `style.css` as `.charts-error{…}` and let
  JS set only the class (inline style may remain as a no-CSS fallback).

### Issue 25 — nit · Gallery/papers error text is colour-only and squeezed into one grid cell
- `js/gallery.js:37-40,199-209` appends the error `<p>` into the grid
  container; with only `color:#ff9d94` (`style.css:1095-1098`) it occupies a
  single ~420px/300px column while the rest of the grid sits empty.
- Fix: `.gallery-error,.papers-error{grid-column:1/-1;padding:1rem;
  border:1px dashed rgba(242,165,65,.6);border-radius:12px}`

### Issue 26 — nit · `animations.css` (gallery enlargement + lightbox) loads late, dynamically
- `index.html:8` links only `style.css`; `js/gallery.js:151-159` injects
  `css/animations.css` after DOMContentLoaded. Until it arrives the
  `.gallery-enlarge-hint` renders as plain inline text after the caption,
  then jumps to the card corner; hover/focus card styles pop in similarly.
- Fix: `<link rel="stylesheet" href="css/animations.css">` after line 8
  (the file is self-contained with fallbacks, `animations.css:1-4`; the
  dynamic loader's guard at `gallery.js:152` prevents double-load).

### Checked, no issue — lightbox & card class coverage
- Every class emitted by `lightbox.js` (`.rd-lightbox-*`, incl. shared
  `-prev/-next` via `.rd-lightbox-nav` and `-restart` via
  `.rd-lightbox-controls button`) has a rule in `animations.css:73-281`.
  Gallery/paper classes (`.gallery-card/.gallery-title/.gallery-caption/
  .paper-card/.paper-year/.paper-status/.status-*`) all exist in
  `style.css:1004-1098` — the problem there is duplication (Issue 15), not
  absence. `.counter[data-target]` spans are inert (no JS/CSS consumes them)
  but their static text is final, so there is no visual gap.

## 8. Print

### Issue 7 — visible defect · Light text colours survive onto white paper
- Location: `css/style.css:935-1002` (print block) vs rules it doesn't override:
  `.math-var{color:var(--ink)}` (`:466-471`), `.gallery-title` (`:1024-1027`),
  `.gallery-caption` (`:1028-1032`), `.stat-number` + `:nth-child` colours
  (`:620-638`), `.section-kicker`/`.eyebrow` sky (`:209-217,400-408`),
  `.hero h1 em` accent (`:231-234` — specificity beats the print `h1{color:#000}`),
  `.factor-label--c/e/t` (`:695-697`), `.paper-year`/`.authors` muted
  (`:1046-1086`), `.paper-card a` sky (`:1092-1094` — beats print `a{color:#000}`).
  Result: near-white `#e6edf7` maths/titles and ~2:1 sky/orange accents on
  white — effectively invisible or illegible in print.
- Fix (append inside the existing `@media print`):
  ```css
  .math-var,.gallery-title,.gallery-caption,.stat-number,.section-kicker,.eyebrow,
  .factor-label--c,.factor-label--e,.factor-label--t,.paper-year,
  .paper-card .authors,.paper-card a,.hero h1 em{color:#111 !important}
  .charts-error{color:#7a3b00 !important;background:#fff !important;border-color:#7a3b00 !important}
  ```

### Issue 28 — nit · Print still shows chart sliders; no page-break protection; URLs not expanded
- The print block hides nav/hero-controls/canvas (`style.css:942-957`) but not
  `.controls-row` (range inputs print uselessly inside chart cards), and has
  no `break-inside` rules, so cards/canvas can split across pages. Link hrefs
  are not expanded, so printed DOI/arXiv references lose their targets.
- Fix:
  ```css
  .controls-row{display:none}
  .chart-card,.card,.stat{break-inside:avoid}
  .references-list a::after{content:" (" attr(href) ")";font-size:.85em}
  ```

### Checked, no issue — print basics
- White background/black body text, hidden nav/hero canvas/overlay, black
  headings, de-shadowed bordered cards (`style.css:935-991`) are sane; the
  dynamically-loaded sheet correctly hides the lightbox/hint in print
  (`animations.css:319-324`).

---

## Prioritised fix list (top 10)

1. **Issue 1** — Re-measure/fix mobile nav height (`--nav-height`, single
   scrollable link row); verify anchored headings at 320/360px.
2. **Issue 2** — Ship `references/bibliography.md` under `website/`; fix both
   `../references/…` hrefs; curl-check 200 from `website/` root.
3. **Issue 3** — Darken hero overlay behind the text column; add `.eyebrow`
   text-shadow.
4. **Issue 4** — Lightbox media `max-width:100%`, `max-height:56-62dvh` on
   mobile; use `dvh` for dialog height.
5. **Issue 5** — Remove inline grid styles from `gallery.js` renderers so the
   ≤720px single-column rules apply (papers overflow ≤340px today).
6. **Issue 7** — Print colour overrides for `.math-var`, stat numbers,
   kickers, card titles, factor/paper labels (light-on-white today).
7. **Issue 6** — Add `#mismatch-readout` element (+`.chart-caption`, min-height)
   so mismatch hover values exist for touch/keyboard/AT.
8. **Issue 8** — Centre `.eq` (`margin-inline:auto` + `text-align:center`),
   verifying 320px overflow behaviour.
9. **Issue 16** — Move factor-bars/table styling from JS inline styles to
   classes; restore `scope`/caption semantics; fluid bar widths.
10. **Issue 11** — QNM slider: `step="0.001"` to match `0.692085`/`toFixed(3)`
    (today it snaps to 0.690 on load).

Next tier: Issues 9 (pill wrap), 10 (maths styling), 12 (mobile lede),
15 (card-rule duplication), 17 (eq role), 18 (44px targets), 20 (hero select CSS).
