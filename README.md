# CVEDR

**CVEDR — إدارة الموقع والتقارير اليومية للمهندسين المدنيين**

موقع لإدارة مواقع الإنشاء وإصدار التقارير اليومية: تسجيل العمالة والمعدات والخامات والأعمال المنفذة والصور، مع تقارير يومية جاهزة، وحاسبات هندسية، ومستخلصات وجداول كميات، ومشاركة واتساب، وعمل دون اتصال.

**Site management and daily reports for civil engineers**: labour, equipment, materials, executed works and photos, daily reports, engineering calculators, BOQ and certificates, WhatsApp sharing, offline-capable.

## Status

- Free trial, not published for sale yet — opinions are being collected first. Trial is free and unlimited for now ("تجريبي — بلا حدود مؤقتاً").
- Languages: Arabic (default), English, Spanish, French, Hindi.
- Built with AI assistance — see the about section inside the site ("نبذه عن كيف تم بناء الموقع") for the full list of tools and sources.

## Live site

Deployed from this repo via GitHub Pages (see [docs/DEPLOY.md](docs/DEPLOY.md)):

`https://civilmuseai7-commits.github.io/cvedr/`

## Stack (all free tiers)

- **Frontend:** Vite + React 19 + TypeScript, static SPA on GitHub Pages
- **Backend:** Supabase free tier (Postgres + Auth + Storage) — optional; the app works locally (IndexedDB/localStorage) without it
- **AI:** Cloudflare Worker (free) proxying Gemini (`models/gemini-3.5-flash-lite`) and Groq (`openai/gpt-oss-120b`); n8n webhook is the optional fallback

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture, layout, hard rules
- [docs/DEPLOY.md](docs/DEPLOY.md) — exact deploy steps (Pages, Supabase, Worker)
- [docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md) — Supabase project + migration + secrets
- [docs/SETUP-WORKER.md](docs/SETUP-WORKER.md) — Cloudflare Worker + AI secrets

## Development

```bash
npm install
npm run build   # must pass
npm run dev     # local dev server
```

Copy `.env` values for local Supabase use (never commit `.env`):

```
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

No secrets, API keys, passwords, or recovery codes are ever committed to this repo.
