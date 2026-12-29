# Deploying `ringdown-source-factors` on Vercel Free + Supabase Free

The site is designed for **progressive enhancement**: it works 100% offline as pure static HTML/CSS/JS with zero required backend, and lights up shareable short-code snapshots + live research tables when paired with Supabase Free.

## 1. Deploy the Static Site to Vercel (Free Hobby Tier)
1. Push `ringdown-source-factors` to a GitHub repo (note `.vercelignore` excludes heavy `*.h5`, `*.npz`, `*.pdf`, `reproduction/`, and `tests/` so uploads stay tiny and fast).
2. In Vercel: **Add New Project → Import Repo**.
   - **Framework Preset:** `Other`
   - **Root Directory:** `./` (Vercel reads `vercel.json`, which sets `"outputDirectory": "website"` and sets long-lived immutable caching on `/assets/*`).
3. Click **Deploy**. No environment variables or build command required!

## 2. Create a Supabase Free Backend (Optional, ~5 minutes)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run `supabase/migrations/001_init_ringdown_backend.sql`.
   - Creates `shared_snapshots`, `sxs_catalog_fits`, and `sbi_posterior_runs` with strict **Row-Level Security (RLS)** (public `SELECT` on all 3; bounded 4 KB `INSERT` on `shared_snapshots` only).
3. Run the local seed generator to create `supabase/seed_data.json` & `supabase/seed.sql`:
   ```powershell
   C:\Python314\python.exe supabase\seed_catalog_and_sbi.py
   ```
   Paste `supabase/seed.sql` into the SQL Editor to populate `BBH:0305` and the `ringdown-sbi` Phase 1 GW250114-like benchmark!
4. Copy your **Project URL** and **anon public key** (Settings → API — **never** use `service_role`!) into `website/js/runtime-config.js`:
   ```js
   window.RINGDOWN_CONFIG = {
     SUPABASE_URL: 'https://<your-ref>.supabase.co',
     SUPABASE_ANON_KEY: '<your-anon-key>'
   };
   ```
5. Push to GitHub — Vercel auto-redeploys. Clicking **Share view** now stores compact snapshots in Supabase (`?snap=<code>`) while still falling back gracefully to pure query permalinks (`?tab=...&n=...&t0=...&spin=...`).

## 3. Free-Tier Notes
- **Vercel Hobby:** 100 GB bandwidth/mo, static edge CDN, HTTPS included.
- **Supabase Free:** 500 MB Postgres, 50k monthly active users, projects pause after 7 days of inactivity (1 click to resume in dashboard).
- **Large GIFs:** If any animation exceeds preferred mobile load times, keep `website/assets/posters/` enabled and consider converting large GIFs to MP4/WebM loops later.
