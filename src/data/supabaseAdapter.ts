// Supabase ServerAdapter for the sync engine (wires src/data/supabase.ts
// into src/data/sync.ts). Only registered when Supabase is configured AND
// the SDK loads; otherwise the app stays fully local (no adapter).
// Maps local records onto the migrations 0001 + 0002 schema. The projects
// table has a jsonb `data` column (migration 0002) carrying the full local
// record, so the soil reference syncs with the project instead of staying
// local-only. Guest data never reaches Supabase (adapter is only used for
// signed-in accounts; guest has no Supabase session, so push returns
// local-only).

import { getSupabaseClient, isSupabaseConfigured, type SupabaseClientLike } from './supabase.ts'
import type { CollectionName } from './types.ts'
import { setServerAdapter, type ServerAdapter, type ServerResult } from './sync.ts'

const TABLE: Record<CollectionName, string> = {
  projects: 'projects',
  reports: 'reports',
  stock: 'stock_items',
  boq: 'boq_items',
  certificates: 'certificates',
  quotes: 'quotes',
}

function mapRow(collection: CollectionName, record: Record<string, unknown>, ownerId: string): Record<string, unknown> {
  const base = { id: record.id, owner_id: ownerId }
  switch (collection) {
    case 'projects':
      return {
        ...base, name: record.name, location: record.location ?? null,
        country: record.country, project_type: record.type ?? null,
        land_area: record.landArea ?? null, land_area_unit: record.landUnit ?? 'm2',
        code_standard: record.code ?? null,
        // Full record (incl. soil reference) in the migration-0002 data column.
        data: record,
      }
    case 'reports':
      return {
        ...base, project_id: record.projectId, report_date: record.date,
        status: record.status ?? 'draft', data: record,
      }
    case 'stock':
      return {
        ...base, project_id: record.projectId, name: record.name,
        unit: record.unit ?? '', quantity: record.balance ?? 0,
      }
    case 'boq':
      return {
        ...base, project_id: record.projectId, description: record.description,
        unit: record.unit ?? '', quantity: record.qtyPlanned ?? 0,
        unit_price: record.rate ?? 0, executed_quantity: record.qtyDone ?? 0,
      }
    case 'certificates':
      return {
        ...base, project_id: record.projectId, number: String(record.number ?? ''),
        total: record.total ?? 0, vat_rate: record.vatRate ?? 0.14, data: record,
      }
    case 'quotes':
      return {
        ...base, project_id: record.projectId ?? null, title: record.title ?? '',
        profit_percent: record.profitPct ?? 0, vat_rate: (record.vatRate as number ?? 14) / 100,
        data: record,
      }
  }
}

async function ownerId(client: SupabaseClientLike): Promise<string | null> {
  const { data } = await client.auth.getSession()
  const session = (data as { session?: { user?: { id?: string } } | null }).session
  return session?.user?.id ?? null
}

function isNetworkMessage(message: string): boolean {
  return /network|fetch|failed to fetch|offline|ECONN|ENOTFOUND|ETIMEDOUT|Load failed/i.test(message)
}

export const supabaseAdapter: ServerAdapter = {
  async push(collection, record): Promise<ServerResult> {
    const client = await getSupabaseClient()
    if (!client) return { ok: false, networkFailure: true, message: 'supabase-not-available' }
    const uid = await ownerId(client)
    if (!uid) return { ok: false, networkFailure: false, message: 'not-signed-in' }
    try {
      const { error } = await client.from(TABLE[collection]).upsert(mapRow(collection, record, uid))
      if (error) {
        if (isNetworkMessage(error.message)) throw new TypeError(error.message)
        return { ok: false, networkFailure: false, message: error.message }
      }
      return { ok: true, networkFailure: false, message: '' }
    } catch (err) {
      if (err instanceof TypeError) throw err
      return { ok: false, networkFailure: false, message: err instanceof Error ? err.message : String(err) }
    }
  },
  async remove(collection, recordId): Promise<ServerResult> {
    const client = await getSupabaseClient()
    if (!client) return { ok: false, networkFailure: true, message: 'supabase-not-available' }
    try {
      const { error } = await client.from(TABLE[collection]).delete().eq('id', recordId)
      if (error) {
        if (isNetworkMessage(error.message)) throw new TypeError(error.message)
        return { ok: false, networkFailure: false, message: error.message }
      }
      return { ok: true, networkFailure: false, message: '' }
    } catch (err) {
      if (err instanceof TypeError) throw err
      return { ok: false, networkFailure: false, message: err instanceof Error ? err.message : String(err) }
    }
  },
}

/** Register the adapter at startup when Supabase is configured.
 *  Safe to call unconditionally: it no-ops (returns false) when the env
 *  vars are missing or the SDK cannot load, and the app stays local. */
export async function registerSupabaseAdapter(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  const client = await getSupabaseClient()
  if (!client) return false
  setServerAdapter(supabaseAdapter)
  return true
}
