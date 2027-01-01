# CVEDR — Cloudflare Worker setup (free tier)

The Worker is the AI proxy at `POST /api/ai-report`. It holds the AI keys as
Worker secrets so they never appear in the repo or in the browser.

## 1. Create the Worker

1. Go to https://dash.cloudflare.com and sign in (free account, no card).
2. **Workers & Pages → Create → Worker**, or from the command line:
   ```
   cd worker
   npx wrangler login
   npx wrangler deploy
   ```
   The Worker name is `cvedr-ai` (see `worker/wrangler.toml`).

## 2. Set the secrets (never in any file)

Exact commands, run from the repo's `worker/` folder:

```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
# paste the free Gemini key from Google AI Studio, then Enter
npx wrangler secret put GROQ_API_KEY
# paste the free Groq key from the Groq console, then Enter
```

Check what is set (names only — values are never shown):

```bash
npx wrangler secret list
# expected: GEMINI_API_KEY, GROQ_API_KEY
```

- `GEMINI_API_KEY` — create a free key in Google AI Studio (https://aistudio.google.com). Model used: `models/gemini-3.5-flash-lite`.
- `GROQ_API_KEY` — create a free key in the Groq console (https://console.groq.com). Model used: `openai/gpt-oss-120b`.

Paste each key when prompted. Keys are stored by Cloudflare, encrypted; `wrangler.toml` contains placeholders only.

## 3. How the endpoint works

- `GET /api/health` → `{"ok":true,"service":"cvedr-ai","configured":{"gemini":true|false,"groq":true|false}}` (booleans only — key values are never returned)
- `POST /api/ai-report` with `{ step: "write" | "review" | "correct", report?, draft?, review?, lang? }`
  - `write` needs `report`; `review` needs `draft`; `correct` needs `draft` + `review`.
  - One AI step per request. The client (`src/admin/aiClient.ts`) orchestrates the 3-step chain (Gemini writes → Groq reviews → Gemini corrects), saves progress after each step, and resumes from the failed step with 1 auto-retry on timeout.
  - Per-step timeout is 180s (AbortController). On timeout the Worker returns HTTP 504 `{ error: "timeout", step, reason: "timeout_after_180s", durationMs }` — the Worker itself does NOT retry; the client retries once and resumes from the failed step without re-calling successful steps.
  - Provider failures return HTTP 502 `{ error: "provider_error", step, reason, durationMs }`; bad shapes return HTTP 400; missing secrets return HTTP 503 (see below).
  - CORS allows only the GitHub Pages origin (`https://civilmuseai7-commits.github.io`) and `http://localhost` / `http://127.0.0.1` dev origins.
  - Prompts are the same as the n8n workflow prompts: Arabic daily-report draft from structured report data, review for completeness/accuracy/consistency, correct by applying the review. Empty sections render as `لا توجد بيانات مسجلة اليوم`.
- If the needed secret is missing, the Worker returns HTTP 503 with:
  ```json
  {"ok":false,"error":"not_configured","step":"write","missing":["GEMINI_API_KEY"],"message":"AI is not configured: Worker secret GEMINI_API_KEY is missing..."}
  ```
- Invalid request shapes return HTTP 400 (`invalid_request` / `invalid_json`).

## 4. Verify

```
curl https://cvedr-ai.<your-subdomain>.workers.dev/api/health
curl -X POST https://cvedr-ai.<your-subdomain>.workers.dev/api/ai-report \
  -H 'content-type: application/json' \
  -d '{"step":"write","report":{}}'
```

With secrets set, the second call should reach the AI step handler (later phases). Without secrets, it returns the `not_configured` JSON above.

## 5. Point the site at the Worker

Set the Worker URL in the app's admin settings after deployment (admin-only). The n8n webhook URL remains the optional fallback (`aiSendMode: direct | n8n`).
