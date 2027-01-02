# CVEDR — GitHub Rebuild Spec (single source of truth)

## What this is
Independent rebuild of the CVEDR website (civil-engineering site management +
daily reports) as a standalone project in `~/workspace/cvedr-github/`, deployed
from GitHub repo `civilmuseai7-commits/cvedr` (public, branch `main`) via
GitHub Pages. The Muse-hosted version stays untouched as backup — NEVER edit,
delete, or read the Muse space `cvedr` or its data.

## Hard rules
- **Free only, no credit card.** GitHub Pages (static) + Supabase free tier
  (Postgres/Auth/Storage) + Cloudflare Workers free tier (AI proxy). n8n is an
  optional fallback only (trial ends ~2027-01-14).
- **NO secrets in any file or commit, ever.** No API key values, passwords,
  or recovery codes. Keys are env vars / Worker secrets / entered in the
  admin UI after deployment. Only placeholders like `YOUR_GEMINI_API_KEY`.
- **No music, no drawings of living beings.** Icons: inline SVG geometry
  only (helmet, building, crane silhouettes are fine — no people/animals).
  No raster images in the repo (snapshot push is UTF-8 only); logo/hero are
  pure CSS/SVG.
- **Inspiration only** from competitor sites — rebuild every feature in
  CVEDR's own style. Never copy a feature, text, or image as-is.
- **Guest mode starts EMPTY, always.** No seeded/demo projects or reports,
  ever, in any mode. This fixes a real bug in the Muse copy where visitors
  saw a leftover test project while the owner's account was empty.
- **Per-account isolation is absolute.** RLS `owner_id = auth.uid()` on every
  table; guest data is local-only (IndexedDB/localStorage), wiped on exit or
  after 24h, convertible to a free account.

## Identity
- Navy `#0b1f3a` / deep navy `#081426`, gold `#d4a017` / `#e8b923`, light
  background `#f5f1e8`, white cards. Arabic-first, RTL for Arabic.
- Languages: Arabic (default), English, Spanish, French, Hindi. Language
  switcher in header. Daily report renders in the chosen interface language.
- Egyptian market language, EGP currency, ECP codes, feddan/qirat units.
- Phone-first, mobile layout, works offline (IndexedDB outbox queue).
- Design (2027-01-02, see `docs/MERGE-LOVABLE.md`): Lovable design system
  ported into this SPA — five themes (navy default, concrete, olive, night,
  graphite, `src/theme.ts`), IBM Plex Sans Arabic + Readex Pro fonts, desktop
  sidebar + phone bottom nav (Home / Projects / + / Reports / More), dark-navy
  blueprint hero, guided 3-step empty state, 7-day habit strip. Lovable's
  TanStack shell, landing sections and AI gateway were NOT adopted.

## Architecture
```
GitHub Pages (static Vite + React + TS SPA, state-based views — no router)
  ├─ Supabase (optional, configured via VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
  │   Auth (email/password) + Postgres (RLS) + Storage (photos)
  │   Local-first: when Supabase is not configured, everything works locally
  │   (IndexedDB + localStorage). Sync queue pushes to Supabase when online.
  └─ Cloudflare Worker (free) — AI proxy at /api/ai-report
       Holds GEMINI_API_KEY + GROQ_API_KEY as Worker secrets.
       One AI step per request (client orchestrates, saves progress after
       each step, resumes from the failed step, 1 auto-retry on timeout):
         1) Gemini models/gemini-3.5-flash-lite writes the draft
         2) Groq openai/gpt-oss-120b reviews it
         3) Gemini corrects → final report
       Empty sections render as "لا توجد بيانات مسجلة اليوم".
       n8n webhook (URL from admin settings) is the optional fallback
       (aiSendMode: direct | n8n). Admin-only.
```

## Sync lessons (must implement, learned from the Muse build)
- Save tries the server FIRST; queue only on a real fetch failure. Never
  trust `navigator.onLine` alone.
- Distinguish real network loss from server rejection. A server-rejected
  item must NOT repeat the notice or block other items.
- Heal legacy data before sending (missing fields, NaN, out-of-range coords).
- "المحفوظ على هذا الجهاز" panel (tap the queue badge / gold bar): lists the
  stuck item, its reason, the server message, Retry and Delete buttons.
- One notice only for a rejected item, then the panel explains.

## Features (all must exist)
1. **Auth:** free accounts (first account = admin), guest mode, login/logout,
   password recovery by one-time recovery code (code shown once at signup,
   stored hashed; new code cancels the old one). Settings gear in header.
2. **Projects:** create/edit/delete, name, location, country (Egypt default;
   switching country changes code/currency/soil/tax defaults), project type,
   land area in its written unit (feddan/qirat/m²/hectare/donum), code
   picker (ECP 203 concrete / ECP 202 soil / ECP 201 loads default in Egypt;
   SBC in Saudi; ACI 318, Eurocode 2, BS 8110 with "withdrawn — legacy only"
   tag; warning when Egypt + non-ECP code chosen; label is "code stated by
   user — not verified by CVEDR"; never auto-certify compliance).
3. **Daily reports:** date, header, weather, labour by trade, equipment,
   materials received/consumed (with delivery-note no.), work completed
   (activity/location/quantity/unit/cumulative/%), planned vs actual, delays
   (start/end time, cause, who was informed), instructions/RFIs/visitors,
   inspections & tests (slump, cubes), safety, photos (timestamp/GPS stamp),
   tomorrow plan, signatures (labelled "electronic acknowledgement — not a
   qualified e-signature under Law 15/2004"). Multi-specialty reports
   (civil + electrical etc., per-specialty + shared items, no duplication).
   Approval workflow: draft → submitted → approved / rejected; approved or
   final reports are locked. Validation with red scroll-to-error. Autosave.
   "Duplicate yesterday" for labour/crews.
4. **Soil section (record only, never compute):** borehole ID/depth, soil
   type/USCS, SPT N by depth, water-table depth, foundation type/depth,
   allowable bearing capacity AS STATED in the geotech report (with
   author/date), problem flags. Never compute bearing capacity from soil
   type. Flag "no soil report on file".
5. **Exports:** report as PDF (print stylesheet), Excel (SheetJS, live
   formulas where sensible), CSV, copy-as-text, WhatsApp share (wa.me link).
6. **Stock / BOQ / certificates:** per-project stock (cement bags, steel t,
   RMC m³), BOQ items with progress vs plan, payment certificates (Egyptian,
   14% VAT), whole-project quantity roll-up.
7. **Calculators (37):** library with search, recent, formula shown under
   each ("كيف تُحسب؟"), worked example, code refs (ECP/SBC/ACI), unit
   switcher, waste %, market-price cost lines, attach result to an open
   report (adds a work row: activity = calculator title, qty = primary
   value, notes = all result lines), WhatsApp share of result.
   Verified examples: rebar 12mm × 12m × 10 bars ≈ 106.7 kg; concrete
   10×5×0.2 m with 5% waste = 10.5 m³, 74 bags; quote 35,000 + 10% profit
   + 14% VAT = 43,890.
8. **Quote builder:** items + quantities + prices → professional quote,
   profit % + VAT 14%, WhatsApp share, PDF/Excel export, import from BOQ,
   create certificate from quote.
9. **Templates library (17 templates, 6 sections):** "what's inside" page;
   2 free templates usable in guest mode (daily report + receipt voucher).
10. **Daily habit card:** streak counter + end-of-day reminder (local only,
    default off, default 19:00, in-page banner; "جرّب التذكير الآن" test
    button; hint states it works only while CVEDR is open — no service
    worker / push).
11. **Regional units converter:** m² / hectare / feddan (4,200 m²) / qirat
    (175 m²) / sahm / donum + land area from X/Y coordinates (shoelace).
12. **Country-adaptive settings:** country switch changes default code,
    currency, soil defaults, tax (Egypt 14% VAT).
13. **About page "نبذه عن كيف تم بناء الموقع":** footer link, visible to
    all (incl. guests), translated to the 5 languages. States the site was
    built with AI-generated content; 7 build steps; full sources list:
    Muse, n8n, Gemini (Google AI Studio), Groq, OpenRouter/DeepSeek/Gemma,
    Claude, ChatGPT, Kimi, Instinct, Lovable, Meta AI, Grok (optional
    reviewer), Google Sheets + Gmail (optional, disabled), Facebook — Daily
    Site Report page, the 50 competitor sites grouped by language
    (10 Arabic, 10 English, 10 Spanish, 10 French, 10 Hindi — see
    research report), codes/soil/legal sources (ECP 203/202/201, SBC, ACI,
    BS, Law 119/2008, PDPL 151/2020, e-signature 15/2004, Horema, Terzaghi
    & Peck, etc.), the 5 benchmark sites (SimilarWeb, CalculatorEdge,
    EngAssist, ArabEngJobs, Site-Engineer.net), Paymob/Fawry as
    planned-not-built. Inspiration-only note. Disclaimers: CVEDR is a
    record/reporting tool, not design/legal/compliance advice; AI drafts
    must be human-reviewed before issue.
14. **Payment: NOT built.** No pricing page, no one-time purchase, no
    Fawry/payment UI in this build (user instruction 2027-01-01). Trial is
    free and unlimited for now, labelled "تجريبي — بلا حدود مؤقتاً".

## Repo layout (~/workspace/cvedr-github/)
```
README.md  docs/ARCHITECTURE.md  docs/DEPLOY.md  docs/SETUP-SUPABASE.md
docs/SETUP-WORKER.md  .github/workflows/deploy.yml  .gitignore
package.json  vite.config.ts  tsconfig.json  index.html
src/  (main.tsx, App.tsx, i18n/, theme.css, modules...)
supabase/  (migrations/*.sql — schema + RLS + storage buckets)
worker/  (Cloudflare Worker: wrangler.toml + src/index.ts, NO secrets)
```

## Module contracts (for parallel agents — DO NOT break these)
- Feature modules live in `src/modules/<name>/` and are auto-discovered via
  `import.meta.glob` (registry built by the CORE agent). Each module exports
  from `index.tsx`: `MODULE = { id, navSection: 'main'|'tools'|'settings',
  order: number, titleKey: string, component: React.ComponentType }`.
  Each module has `strings.ts` exporting
  `STRINGS: Record<'ar'|'en'|'es'|'fr'|'hi', Record<string,string>>`.
- Modules must be SELF-CONTAINED: never import from `src/data/*` (built by
  CORE in parallel). A module that needs app data receives it via props
  (e.g. `onAttachToReport?: (row: WorkRow) => void`,
  `onSave?: (data) => void`, `initialData?: unknown`). The integration phase
  wires props to the real store.
- Only the CORE agent edits `src/App.tsx`, `src/i18n/index.ts`,
  `src/registry.ts`, `src/data/*`, `src/auth/*`, `src/exports/*`.
  Only the TOOLS agent edits `src/modules/calculators|quotes|templates|units/`.
  Only the AI agent edits `worker/*`, `src/modules/about/`, `src/admin/*`,
  `src/data/supabase.ts`.
- `npm run build` must pass at the end of every agent's work (tsc checks all
  files, so keep modules self-contained and typed).

## Build / verify
- `npm install && npm run build` must pass. Serve `dist/` and smoke-test:
  home, login/guest, new project, new report, one calculator + attach,
  quote, templates, about page — no console errors, no horizontal overflow
  at 390px width.
- Calculator checks: rebar 12mm×12m×10 ≈ 106.7 kg; concrete 10×5×0.2 +5%
  = 10.5 m³ / 74 bags; quote 35000 +10% +14% = 43,890.
- Push in small commits to `civilmuseai7-commits/cvedr` branch `main` via
  the GitHub connector `push-files` (read
  /opt/hatch/connectors/github/references/snapshot-push.md first).
  Snapshot limits: ≤2000 files, ≤16 MiB UTF-8, no binaries, no deletions.
  Never push node_modules, dist, or any secret. Never select README.md in
  a snapshot (it already exists remotely — update it separately via
  create_or_update_file if needed).
- KNOWN ISSUE (2027-01-01): `push-files` was rejected by GitHub with
  `403 Resource not accessible by integration` on `POST .../git/trees`
  even though single-file writes via `create_or_update_file` worked before
  and read access works. The scaffold manifest is ready at
  `/home/hatch/workspace/cvedr-github-manifest.txt` — retry the push with
  it after feature work; if it still 403s, fall back to per-file
  `create_or_update_file` pushes (each needs approval) and report the
  blocker to the parent agent.
