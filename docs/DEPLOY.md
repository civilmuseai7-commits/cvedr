# CVEDR — Deploy

Exact steps to get the scaffold live. All free tiers, no credit card.

## 1. Enable GitHub Pages

1. Open the repo `civilmuseai7-commits/cvedr` on GitHub.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Push to `main` (or run the workflow manually: **Actions → Deploy to GitHub Pages → Run workflow**).
4. The site will be live at `https://civilmuseai7-commits.github.io/cvedr/`.
5. The workflow (`.github/workflows/deploy.yml`) runs `npm ci` + `npm run build` and deploys `dist/`.

## 2. Create the Supabase project

See [SETUP-SUPABASE.md](SETUP-SUPABASE.md). Summary:

1. Create a free project at https://supabase.com (no card required).
2. In the Supabase dashboard, open the **SQL Editor** and run `supabase/migrations/0001_init.sql`.
3. Copy the project URL and anon key from **Settings → API**.
4. In the GitHub repo, add them as repository secrets (**Settings → Secrets and variables → Actions**):
   - `VITE_SUPABASE_URL` — e.g. `https://YOUR_PROJECT_REF.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` — the anon/public key (never the service-role key)
5. Push a commit (or re-run the workflow) so the build picks the secrets up.
6. Without these secrets the site still works fully in local mode (IndexedDB/localStorage); Supabase only adds cloud sync and accounts.

## 3. Create the Cloudflare Worker

See [SETUP-WORKER.md](SETUP-WORKER.md). Summary:

1. Create a free Cloudflare account and a Worker named `cvedr-ai` from the `worker/` folder.
2. Set the secrets (never in any file):
   - `GEMINI_API_KEY` — from Google AI Studio (free tier)
   - `GROQ_API_KEY` — from Groq console (free tier)

   Exact commands (from `worker/`):

   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put GROQ_API_KEY
   npx wrangler secret list   # names only — values are never shown
   ```

3. Deploy. The AI endpoint is `POST /api/ai-report`.
4. Without the secrets, the endpoint returns a clear `not_configured` JSON (HTTP 503) — the site must surface that message, not crash.

### AI section — how the chain runs

- One Worker request = one AI step. The client (`src/admin/aiClient.ts`,
  `sendReportToAI`) runs write (Gemini `models/gemini-3.5-flash-lite`) →
  review (Groq `openai/gpt-oss-120b`) → correct (Gemini), saving progress
  after each step via its `onProgress` callback.
- Per-step wait is 180s; on timeout the client retries once and resumes
  from the failed step without re-calling successful steps. The Worker
  itself never retries.
- On any failure the client returns `{ step, reason, durationMs, attempts }`
  — surface `step` + `reason` in the UI, never a stack trace.
- Send mode is chosen in admin settings (`src/admin/AdminSettings.tsx`,
  admin-only): `direct` (Worker, primary) or `n8n` (webhook fallback —
  n8n trial ends ~2027-01-14). The Worker URL and n8n webhook URL are
  entered there after deployment; API keys are Worker secrets only.
- Empty sections in AI output render as `لا توجد بيانات مسجلة اليوم`.
- Health check: `GET https://<worker>/api/health` returns
  `{"ok":true,"service":"cvedr-ai","configured":{"gemini":bool,"groq":bool}}`.

## 4. Verify

- Open the Pages URL: home loads, language switcher works (Arabic default, RTL), no console errors.
- Guest mode starts EMPTY — no projects, no reports.
- `GET https://<worker>/api/health` returns `{"ok":true,...}`.
