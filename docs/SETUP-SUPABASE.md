# CVEDR — Supabase setup (free tier)

## 1. Create the project

1. Go to https://supabase.com and sign in (free account, no card).
2. **New project** → pick a name (e.g. `cvedr`), a database password (store it in a password manager — never in this repo), a region close to Egypt (e.g. EU Central).
3. Wait for the project to finish provisioning.

## 2. Run the migration

1. In the Supabase dashboard, open **SQL Editor → New query**.
2. Paste the contents of `supabase/migrations/0001_init.sql` and run it.
3. It creates these tables, all with `owner_id uuid`, RLS enabled, and a policy `owner_id = auth.uid()`:
   `profiles`, `projects`, `reports`, `report_photos`, `stock_items`, `boq_items`, `certificates`, `quotes`, `templates_usage`.
4. It also creates the private Storage bucket `report-photos` with owner-scoped policies (object paths start with the user's uid).

Verify: **Table Editor** should list the 9 tables; **Storage** should list the `report-photos` bucket.

## 3. Get the keys

**Settings → API**:

- **Project URL** → this is `VITE_SUPABASE_URL` (e.g. `https://YOUR_PROJECT_REF.supabase.co`)
- **anon / public key** → this is `VITE_SUPABASE_ANON_KEY`

Never use the **service_role** key in the website — it bypasses RLS.

## 4. Add them as GitHub repo secrets

In the repo `civilmuseai7-commits/cvedr`: **Settings → Secrets and variables → Actions → New repository secret**:

- Name `VITE_SUPABASE_URL`, value = Project URL
- Name `VITE_SUPABASE_ANON_KEY`, value = anon key

The deploy workflow passes them to `npm run build` as env vars. Re-run the workflow after adding them.

## 5. Auth

Email/password auth is enabled by default in Supabase. The first account created in the app is the admin. Password recovery uses a one-time recovery code (shown once at signup, stored hashed; creating a new code cancels the old one) — implemented in the app, not in Supabase.

## 6. Local development

Copy the same two values into a local `.env` file (never committed — `.env` is in `.gitignore`):

```
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Without them, the app runs fully in local mode.
