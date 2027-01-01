# CVEDR — Architecture

## Overview

```
GitHub Pages (static Vite + React 19 + TypeScript SPA, state-based views — no router)
  ├─ Supabase (optional, via VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
  │   Auth (email/password) + Postgres (RLS) + Storage (report photos)
  │   Local-first: when Supabase is not configured, everything works locally
  │   (IndexedDB + localStorage). A sync queue pushes to Supabase when online.
  └─ Cloudflare Worker (free) — AI proxy at POST /api/ai-report
       Holds GEMINI_API_KEY + GROQ_API_KEY as Worker secrets.
       One AI step per request; the client orchestrates the chain and saves
       progress after each step, resuming from the failed step:
         1) Gemini models/gemini-3.5-flash-lite writes the draft
         2) Groq openai/gpt-oss-120b reviews it
         3) Gemini corrects → final report
       Empty sections render as "لا توجد بيانات مسجلة اليوم".
       n8n webhook (URL from admin settings) is the optional fallback
       (aiSendMode: direct | n8n). Admin-only.
```

## Repo layout

| Path | What it is |
| --- | --- |
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite + React app at repo root (`base: './'` for GitHub Pages) |
| `src/` | `main.tsx`, `App.tsx`, `i18n/` (5 languages), `theme.css` (navy/gold), `modules/` in later phases |
| `supabase/migrations/` | Postgres schema + RLS + storage bucket (`0001_init.sql`) |
| `worker/` | Cloudflare Worker: `wrangler.toml` + `src/index.ts` (AI proxy stub) |
| `.github/workflows/deploy.yml` | Build on push to `main`, deploy `dist/` to GitHub Pages |
| `docs/` | Architecture, deploy, Supabase setup, Worker setup |

## Identity

- Navy `#0b1f3a` / deep navy `#081426`, gold `#d4a017` / `#e8b923`, light background `#f5f1e8`, white cards.
- Arabic-first, RTL for Arabic. Languages: Arabic (default), English, Spanish, French, Hindi.
- Egyptian market language, EGP currency, ECP codes, feddan/qirat units.
- Phone-first, mobile layout, works offline (IndexedDB outbox queue).

## Hard rules

- **Free only, no credit card.** GitHub Pages + Supabase free tier + Cloudflare Workers free tier.
- **NO secrets in any file or commit, ever.** Keys are env vars / Worker secrets / entered in the admin UI after deployment. Only placeholders like `YOUR_GEMINI_API_KEY`.
- **No music, no drawings of living beings.** Icons: inline SVG geometry only. No raster images in the repo.
- **Inspiration only** from competitor sites — rebuild every feature in CVEDR's own style.
- **Guest mode starts EMPTY, always.** No seeded/demo projects or reports, ever, in any mode.
- **Per-account isolation is absolute.** RLS `owner_id = auth.uid()` on every table; guest data is local-only, wiped on exit or after 24h.

## Sync lessons (learned from the Muse build — must be implemented)

- Save tries the server FIRST; queue only on a real fetch failure. Never trust `navigator.onLine` alone.
- Distinguish real network loss from server rejection. A server-rejected item must NOT repeat the notice or block other items.
- Heal legacy data before sending (missing fields, NaN, out-of-range coords).
- "المحفوظ على هذا الجهاز" panel (tap the queue badge / gold bar): lists the stuck item, its reason, the server message, Retry and Delete buttons.
- One notice only for a rejected item, then the panel explains.

## Payment: NOT built

No pricing page, no one-time purchase, no Fawry/payment UI in this build. Trial is free and unlimited for now, labelled "تجريبي — بلا حدود مؤقتاً".

## CORE layer (built 2027-01-01, agent: CORE)

- `src/data/types.ts` — Project, Report (+ 12 DPR sections), WorkRow, LabourRow,
  EquipmentRow, MaterialRow, StockItem, BoqItem, Certificate, Quote, PhotoMeta,
  Account, SoilReference (record-only; bearing capacity is copied from the
  geotech report, never computed).
- `src/data/idb.ts` — tiny IndexedDB promise wrapper with localStorage fallback.
- `src/data/store.ts` — local-first store, keyed by accountId; guest data under
  `guest`, wiped on logout/exit and after 24h; debounced autosave; approved
  reports locked (corrections only as dated addenda); `duplicateYesterday`.
- `src/data/sync.ts` — sync engine per the lessons above. Server adapter is
  pluggable via `setServerAdapter()`; without one the app is fully local.
  `src/data/supabase.ts` (AI agent) registers the real adapter — integration
  still needs that one-line wiring.
- `src/data/countries.ts` — country defaults (code/currency/tax; Egypt 14% VAT),
  land-unit conversions (feddan 4,200 m², qirat 175 m², sahm 7.293 m²).
- `src/auth/auth.ts` — local free accounts (SHA-256 password hashes, first
  account = admin), guest mode (empty), recovery code (shown once, hash stored,
  new code cancels the old). Supabase Auth replaces this when configured.
- `src/registry.ts` — `import.meta.glob` auto-discovery of `src/modules/*/index.tsx`
  and `*/strings.ts`; strings merged into the i18n dict by `getDict()`.
- `src/i18n/index.ts` — all core strings in ar/en/es/fr/hi.
- `src/exports/exports.ts` — print/PDF (`#cvedr-print-area` + print CSS),
  Excel via SheetJS (live SUM formula for man-hours), CSV, copy-as-text,
  WhatsApp `wa.me` share.
- `src/components/*` — AuthPanel, SyncPanel (+ header badge), ProjectForm
  (code picker + Egypt warning + soil section), ReportForm (full DPR + approval
  workflow + validation scroll-to-error + autosave), ReportView, StockPage
  (stock/BOQ roll-up/certificates), QuotesPage (profit + VAT; 35,000 + 10% +
  14% = 43,890 verified), SettingsPanel (country/AI mode/recovery code).
- `src/App.tsx` — header (logo SVG, 5-language switcher, settings gear, sync
  badge + gold bar opening the stuck-items panel), state-based views, home
  dashboard with the daily-habit slot (renders module `habit`/`daily-habit`
  when the TOOLS agent ships it), footer with About link + disclaimer.

Verification: core-only `tsc` passes; `vite build` passes; 38/38 node unit
checks pass (store/auth/sync/quote math); `vite preview` home + JS asset
return 200. Full `npm run build` passes (exit 0) — the 8 TS errors in
`src/modules/*` seen mid-session were fixed by the TOOLS agent in parallel.
