// CVEDR — Supabase client (optional).
//
// The app is local-first: when Supabase is NOT configured, everything works
// locally (IndexedDB + localStorage) and this module returns null.
// Configure it with the Vite env vars (see docs/SETUP-SUPABASE.md):
//   VITE_SUPABASE_URL      e.g. https://YOUR_PROJECT_REF.supabase.co
//   VITE_SUPABASE_ANON_KEY the anon/public key (never the service-role key)
//
// Tables + RLS policies live in supabase/migrations/0001_init.sql — every
// table has owner_id = auth.uid() and guest data never reaches Supabase.
// The @supabase/supabase-js package is loaded lazily (dynamic import) so
// the app starts fast and runs locally when Supabase is not configured;
// see the note above getSupabaseClient for how the missing-config case
// is handled.

// Minimal shape of the parts of the Supabase client CVEDR uses.
// Kept intentionally small: callers that need more of the SDK should extend
// this interface, not import the SDK directly.
export interface SupabaseClientLike {
  auth: {
    getSession: () => Promise<{ data: { session: unknown } }>
    onAuthStateChange: (
      cb: (event: string, session: unknown) => void,
    ) => { data: { subscription: { unsubscribe: () => void } } }
    signInWithPassword: (creds: {
      email: string
      password: string
    }) => Promise<{ data: unknown; error: { message: string } | null }>
    signUp: (creds: {
      email: string
      password: string
    }) => Promise<{ data: unknown; error: { message: string } | null }>
    signOut: () => Promise<{ error: { message: string } | null }>
  }
  from: (table: string) => {
    select: (columns?: string) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> & {
      eq: (column: string, value: unknown) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
    }
    insert: (values: Record<string, unknown> | Record<string, unknown>[]) => Promise<{ data: unknown; error: { message: string } | null }>
    upsert: (values: Record<string, unknown> | Record<string, unknown>[]) => Promise<{ data: unknown; error: { message: string } | null }>
    update: (values: Record<string, unknown>) => {
      eq: (column: string, value: unknown) => Promise<{ data: unknown; error: { message: string } | null }>
    }
    delete: () => {
      eq: (column: string, value: unknown) => Promise<{ data: unknown; error: { message: string } | null }>
    }
  }
  storage: {
    from: (bucket: string) => {
      upload: (path: string, file: Blob) => Promise<{ data: unknown; error: { message: string } | null }>
      getPublicUrl: (path: string) => { data: { publicUrl: string } }
    }
  }
}

// The @supabase/supabase-js package IS a dependency (installed in the
// integration phase). The import is marked /* @vite-ignore */ so Vite
// leaves it as a runtime dynamic import instead of bundling it eagerly;
// a failed import is caught and returns null (local mode).
// Because the SDK's SupabaseClient type does not structurally overlap
// SupabaseClientLike, the cast goes through `unknown`.

function readEnv(): { url: string; anonKey: string } {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
  return {
    url: (env.VITE_SUPABASE_URL ?? '').trim(),
    anonKey: (env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
  }
}

/** True only when both Supabase env vars are set (non-empty). */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readEnv()
  return url !== '' && anonKey !== ''
}

let clientPromise: Promise<SupabaseClientLike | null> | null = null

/**
 * Lazily create (and cache) the Supabase client.
 * Returns null when Supabase is not configured or the SDK cannot be loaded
 * — callers must fall back to local mode in that case, never crash.
 */
export function getSupabaseClient(): Promise<SupabaseClientLike | null> {
  if (!clientPromise) {
    clientPromise = (async (): Promise<SupabaseClientLike | null> => {
      const { url, anonKey } = readEnv()
      if (url === '' || anonKey === '') return null
      try {
        const mod = await import(/* @vite-ignore */ '@supabase/supabase-js')
        return mod.createClient(url, anonKey) as unknown as SupabaseClientLike
      } catch {
        return null
      }
    })()
  }
  return clientPromise
}
