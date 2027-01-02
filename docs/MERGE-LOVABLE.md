# Merge plan: Lovable CVEDR design → main CVEDR (GitHub Pages)

Date: 2027-01-02. Coordinator analysis of:
- Lovable source: `civilmuseai7-commits/web-wonder-evaluator` (private, main @ 6a07b04,
  "Add project README", 2027-01-02). TanStack Start 1.168 + TanStack Router + Vite 8 +
  Tailwind v4 + Radix/shadcn + React 19.2. Published at
  https://web-wonder-evaluator.lovable.app/.
- Main source: `civilmuseai7-commits/cvedr` (public, main), local copy
  `~/workspace/cvedr-github/` (Vite 6 + React 19 + TypeScript SPA, state-based views,
  no router). Live at https://civilmuseai7-commits.github.io/cvedr/.

## Direction decision: port the Lovable DESIGN into our SPA (not the reverse)

Adopting the Lovable shell would mean rewriting the whole app onto TanStack Start:
SSR + nitro server functions + Lovable AI gateway + Supabase server auth. That stack
cannot run as a static GitHub Pages site (Pages serves static files only), and our
data model is strictly richer (soil section, multi-specialty reports, approval
workflow, certificates, 37 calculators, 17 templates, quotes with profit+VAT,
recovery codes, offline sync engine with server-rejection handling). The Lovable
app's real value is its design system, shell layout, and guided copy — all portable
as plain CSS/React with **zero new dependencies** (no Tailwind, no Radix, no lucide;
icons stay inline SVG geometry per SPEC).

## What is ported (Lovable → main)

| Lovable source | Ported as | Notes |
|---|---|---|
| `src/styles.css` design tokens (5 `[data-theme]` blocks, oklch) | `src/theme.css` rewrite | Same token values: navy (default), concrete, olive, night, graphite. Legacy vars (`--navy`, `--gold`, …) kept as aliases so existing inline styles keep working. |
| Fonts: IBM Plex Sans Arabic + Readex Pro (Google Fonts) | `<link>` in `index.html` | Body = Plex Sans Arabic, headings = Readex Pro. |
| Theme boot script + `THEME_KEY=cvedr-theme` | Inline boot script in `index.html` + new `src/theme.ts` | Applies saved theme before paint; dark themes add `.dark`. Default: night if `prefers-color-scheme: dark`, else navy. |
| `src/components/app-shell.tsx` layout | `src/App.tsx` shell rework | Sticky phone top bar (logo + lang + theme), desktop sidebar (lg), phone bottom nav (Home / Projects / big + / Reports / More sheet). Same section list. |
| `src/routes/index.tsx` home | `src/App.tsx` home view rework | Hero (`surface-hero`: navy gradient + blueprint grid), 4 stat cards, "ابدأ في ثلاث خطوات" empty state, habit week strip, latest reports / my projects lists, calculators + BOQ shortcut cards, disclaimer line. |
| `src/components/theme-picker.tsx` (Swatch + ThemeGrid) | Theme grid in `src/components/SettingsPanel.tsx` + header theme button | Swatch drawn with `data-theme` + CSS (sidebar/brand/primary blocks). |
| `src/components/reminder.tsx` + `src/lib/reminder.ts` | Restyle `src/modules/units/habit.tsx` | Logic already exists (reminder ON/OFF, time, test button, in-page banner, Notification only if granted). Add Lovable's week strip + flame streak layout. |
| Guided copy + empty states (i18n dicts) | New keys in `src/i18n/index.ts` (all 5 langs) | Arabic strings translated via Lovable's `en/es/fr/hi.json` where the exact Arabic key exists; the rest translated by hand (short UI strings). |
| `src/lib/report-text.ts` | Nothing to port | Our `src/exports/exports.ts` already has copy-as-text + WhatsApp share + print/Excel/CSV. |
| `src/lib/about-data.ts` (50 sites, tools, codes) | Nothing to port | Our `src/modules/about/` already lists the same 50 sites and tools (incl. Lovable). |

## What is kept (ours — not Lovable)

Supabase schema + adapter, Cloudflare Worker AI proxy, integrated 3-step AI chain
(Gemini → Groq → Gemini), accounts + guest + recovery code, offline sync engine,
37 calculators, 17 templates, quote builder (profit + VAT), units converter
(feddan/qirat/shoelace), soil section, code picker, approval workflow, certificates,
5-language i18n, `deploy.yml` (untouched — App cannot write workflow files).

## What is dropped (Lovable)

- TanStack Start / Router / SSR / server functions / `routeTree.gen.ts` / nitro.
- `@lovable.dev/ai-gateway` AI draft (server function, model `openai/gpt-6.1-sol`,
  Lovable credits — paid, not free-tier, and cannot run on Pages). Our Gemini/Groq
  chain stays.
- Drizzle + postgres (stub `drizzle/schema.ts`, 60 bytes), `src/server.ts`,
  `src/start.ts`, `src/integrations/supabase/*` server auth (their generic
  `records`-table sync is weaker than our sync engine; our adapter stays).
- Radix/shadcn UI, Tailwind v4, sonner toasts, recharts, date-fns, react-hook-form,
  zod — none needed for the ported design.
- Their "landing" sections (why CVEDR / Excel-vs-CVEDR comparison / FAQ): they do
  NOT exist in the repo (grep: no hits in routes, components, or i18n JSONs) nor in
  the deployed HTML snapshot — the earlier browser report misread them. Not ported,
  not invented.
- Their `.env` (committed in the private Lovable repo, 413 bytes): **never read,
  never copied**. Flag: it must be removed from git history and any keys in it
  rotated — that repo is private but a committed .env is a live secret risk.

## File-level mapping (implementation)

1. `index.html` — fonts preconnect + stylesheet; theme+lang boot script.
2. `src/theme.ts` (new) — THEMES list, `getTheme`/`setTheme`, `applyTheme`.
3. `src/theme.css` — full rewrite (tokens, panel, surface-hero, shadow-card,
   sidebar, bottom nav, swatch, buttons, print rules). Legacy aliases kept.
4. `src/i18n/index.ts` — new keys (themes, shell, home stats/steps, settings).
5. `src/App.tsx` — shell + home rework; theme state; keep all store/auth/sync logic.
6. `src/components/SettingsPanel.tsx` — theme grid section.
7. `src/modules/units/habit.tsx` — week strip + flame layout (logic unchanged).
8. No changes to: `src/data/*`, `src/admin/*`, `src/auth/*`, `supabase/*`,
   `worker/*`, `src/modules/calculators/*`, `src/modules/templates/*`,
   `src/modules/quotes/*`, `src/exports/*`, `.github/workflows/deploy.yml`.

## Verification

- `npm ci && npm run build` must pass (tsc + vite).
- `node --test src/modules/calculators/__tests__/calc.test.mjs` must pass.
- Push via `github push-files` (never `.github/workflows`), then check
  https://civilmuseai7-commits.github.io/cvedr/ returns the new version
  (hero + bottom nav + theme tokens) with HTTP 200.
- Spot-check: 5 themes switch, 5 languages switch, guest empty state, no
  console errors from missing assets, print CSS intact.

## Push status — 2027-01-02 (pending approval, NOT yet pushed)

- Implementation finished locally: `npm run build` passes (tsc + vite, 4.02s),
  calculator tests pass (`node --test src/modules/calculators/__tests__/calc.test.mjs`),
  all 41 new i18n keys present in all 5 languages.
- Pre-push sync checks done: remote head is `20c782d2`; all 9 modified files
  are byte-identical to local HEAD (no divergence); the 3 new files
  (`src/theme.ts`, `src/components/theme-ui.tsx`, `docs/MERGE-LOVABLE.md`)
  do not exist remotely yet; no secrets or payment UI in the changed files.
- The push was attempted once and did NOT happen: the GitHub write approval
  card expired unanswered (`approval_expired`,
  approval_id `connector-attempt-c650f271f6e61d33016b2e0a3abda75d8d3bab819dddbf17003418ac330da51c`).
  Do not retry until the user approves.
- To retry (from the parent agent, after approval): the NUL-delimited manifest
  is at `/tmp/cvedr-merge-paths.txt` (12 files, includes SPEC.md); re-verify the
  head is still `20c782d2` first, then run:
  `github push-files --owner civilmuseai7-commits --repo cvedr --branch main
  --message "feat(ui): port Lovable design system into SPA (5 themes, sidebar/bottom nav, hero, habit strip)"
  --source-dir /home/hatch/workspace/cvedr-github --paths-file /tmp/cvedr-merge-paths.txt`
  Then update the sync record with the confirmed commit SHA and verify
  https://civilmuseai7-commits.github.io/cvedr/ serves the merged site.
- Separate note: a `git fetch origin` to re-sync the local clone also timed out
  on approval; local git HEAD is still `37818ce` (behind remote `20c782d2`,
  which only differs by the deploy.yml commits). That sync is optional and
  also waits on approval.
