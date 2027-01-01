// Sync engine — implements the SPEC sync lessons learned from the Muse build:
//  1. Save tries the server FIRST; queue only on a real fetch failure.
//     Never trust navigator.onLine alone.
//  2. Distinguish real network loss from server rejection. A server-rejected
//     item must NOT repeat the notice or block other items.
//  3. Heal legacy data before sending (missing fields, NaN, out-of-range coords).
//  4. "المحفوظ على هذا الجهاز" panel data: stuck item, reason, server message,
//     Retry and Delete. One notice only for a rejected item.
//
// The server adapter is pluggable: the Supabase adapter (src/data/supabase.ts,
// owned by the AI agent) registers itself via setServerAdapter() at startup.
// Without an adapter the app works fully locally and the queue is a no-op
// (items are kept locally and marked "saved on this device").

import { kv } from './idb.ts'
import type { CollectionName } from './types.ts'

export type SyncState = 'synced' | 'pending' | 'rejected' | 'offline' | 'local-only'

export interface QueuedItem {
  id: string
  accountId: string
  collection: CollectionName
  recordId: string
  payload: Record<string, unknown>
  attempts: number
  /** 'network' = real fetch failure (retryable); 'rejected' = server said no. */
  state: 'queued' | 'rejected'
  reason: string
  serverMessage: string
  createdAt: string
  updatedAt: string
}

export interface ServerResult {
  ok: boolean
  /** True when the failure was a network/fetch failure (retryable). */
  networkFailure: boolean
  /** Server message for a rejection (4xx / validation), shown in the panel. */
  message: string
}

export interface ServerAdapter {
  /** Push one record to the server. Must throw on network failure. */
  push(collection: CollectionName, record: Record<string, unknown>): Promise<ServerResult>
  /** Delete one record on the server. */
  remove(collection: CollectionName, recordId: string): Promise<ServerResult>
}

let adapter: ServerAdapter | null = null

export function setServerAdapter(a: ServerAdapter | null): void {
  adapter = a
}

export function hasServerAdapter(): boolean {
  return adapter !== null
}

const listeners = new Set<() => void>()

export function onSyncChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

function emit(): void {
  listeners.forEach((fn) => fn())
}

function outboxKey(accountId: string): string {
  return `${accountId}:outbox`
}

export async function getOutbox(accountId: string): Promise<QueuedItem[]> {
  return (await kv.get<QueuedItem[]>(outboxKey(accountId))) ?? []
}

async function setOutbox(accountId: string, items: QueuedItem[]): Promise<void> {
  await kv.set(outboxKey(accountId), items)
  emit()
}

/** Heal legacy data before sending: fill missing fields, fix NaN, clamp coords. */
export function healRecord(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...record }
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === 'number' && !Number.isFinite(v)) out[k] = null
    if (v === undefined) out[k] = null
  }
  if (typeof out.lat === 'number') out.lat = Math.max(-90, Math.min(90, out.lat))
  if (typeof out.lng === 'number') out.lng = Math.max(-180, Math.min(180, out.lng))
  if (out.id == null || out.id === '') out.id = `healed-${Date.now().toString(36)}`
  if (out.accountId == null) out.accountId = 'guest'
  if (out.updatedAt == null) out.updatedAt = new Date().toISOString()
  return out
}

export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true // fetch throws TypeError on network failure
  const msg = err instanceof Error ? err.message : String(err)
  return /network|fetch|failed to fetch|offline|ECONN|ENOTFOUND|ETIMEDOUT/i.test(msg)
}

/**
 * Submit one record: try the server FIRST. Only queue on a real fetch
 * failure. A server rejection is recorded once (no repeat notice, does not
 * block other items) and the local copy stays saved on this device.
 */
export async function submit(
  accountId: string,
  collection: CollectionName,
  record: Record<string, unknown>,
): Promise<{ state: SyncState; message: string }> {
  const healed = healRecord(record)
  if (!adapter) {
    return { state: 'local-only', message: 'saved-on-device' }
  }
  try {
    const res = await adapter.push(collection, healed)
    if (res.ok) {
      await dropFromOutbox(accountId, collection, String(healed.id))
      return { state: 'synced', message: '' }
    }
    // Server rejected the item: record it once, do not requeue, do not block.
    await markRejected(accountId, collection, healed, res.message)
    return { state: 'rejected', message: res.message }
  } catch (err) {
    if (isNetworkError(err)) {
      await enqueue(accountId, collection, healed, 'network')
      return { state: 'offline', message: 'network' }
    }
    // Unknown error: treat as rejection, not as a network retry loop.
    const msg = err instanceof Error ? err.message : String(err)
    await markRejected(accountId, collection, healed, msg)
    return { state: 'rejected', message: msg }
  }
}

async function enqueue(
  accountId: string,
  collection: CollectionName,
  payload: Record<string, unknown>,
  reason: string,
): Promise<void> {
  const items = await getOutbox(accountId)
  const id = String(payload.id)
  const existing = items.find((i) => i.collection === collection && i.recordId === id)
  if (existing) {
    existing.payload = payload
    existing.attempts += 1
    existing.updatedAt = new Date().toISOString()
  } else {
    items.push({
      id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      accountId, collection, recordId: id, payload,
      attempts: 0, state: 'queued', reason,
      serverMessage: '', createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
  }
  await setOutbox(accountId, items)
}

async function markRejected(
  accountId: string,
  collection: CollectionName,
  payload: Record<string, unknown>,
  serverMessage: string,
): Promise<void> {
  const items = await getOutbox(accountId)
  const id = String(payload.id)
  const existing = items.find((i) => i.collection === collection && i.recordId === id)
  if (existing) {
    existing.state = 'rejected'
    existing.serverMessage = serverMessage
    existing.payload = payload
    existing.updatedAt = new Date().toISOString()
  } else {
    items.push({
      id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      accountId, collection, recordId: id, payload,
      attempts: 0, state: 'rejected', reason: 'server-rejected',
      serverMessage, createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
  }
  await setOutbox(accountId, items)
}

export async function dropFromOutbox(
  accountId: string, collection: CollectionName, recordId: string,
): Promise<void> {
  const items = await getOutbox(accountId)
  await setOutbox(
    accountId,
    items.filter((i) => !(i.collection === collection && i.recordId === recordId)),
  )
}

/** Retry one stuck item (queued or rejected). Returns its new state. */
export async function retryItem(accountId: string, itemId: string): Promise<SyncState> {
  const items = await getOutbox(accountId)
  const item = items.find((i) => i.id === itemId)
  if (!item) return 'synced'
  if (!adapter) return 'local-only'
  try {
    const res = await adapter.push(item.collection, healRecord(item.payload))
    if (res.ok) {
      await dropFromOutbox(accountId, item.collection, item.recordId)
      return 'synced'
    }
    item.state = 'rejected'
    item.serverMessage = res.message
    item.updatedAt = new Date().toISOString()
    await setOutbox(accountId, items)
    return 'rejected'
  } catch (err) {
    if (isNetworkError(err)) {
      item.state = 'queued'
      item.attempts += 1
      item.updatedAt = new Date().toISOString()
      await setOutbox(accountId, items)
      return 'offline'
    }
    item.state = 'rejected'
    item.serverMessage = err instanceof Error ? err.message : String(err)
    item.updatedAt = new Date().toISOString()
    await setOutbox(accountId, items)
    return 'rejected'
  }
}

/** Delete a stuck item from the outbox (local copy stays saved on this device). */
export async function deleteQueuedItem(accountId: string, itemId: string): Promise<void> {
  const items = await getOutbox(accountId)
  await setOutbox(accountId, items.filter((i) => i.id !== itemId))
}

/**
 * Flush the queue: send queued items one by one. A rejected item never
 * blocks the others — it is skipped and left in the panel.
 */
export async function flushQueue(accountId: string): Promise<{ sent: number; stillQueued: number; rejected: number }> {
  if (!adapter) return { sent: 0, stillQueued: 0, rejected: 0 }
  const items = await getOutbox(accountId)
  let sent = 0
  let rejected = 0
  for (const item of items) {
    if (item.state === 'rejected') { rejected += 1; continue }
    const state = await retryItem(accountId, item.id)
    if (state === 'synced') sent += 1
    else if (state === 'rejected') rejected += 1
    else if (state === 'offline') break // network is down — stop, do not spin
  }
  const remaining = await getOutbox(accountId)
  return { sent, stillQueued: remaining.filter((i) => i.state === 'queued').length, rejected }
}

/** Panel data for "المحفوظ على هذا الجهاز": every stuck item with its reason. */
export async function stuckItems(accountId: string): Promise<QueuedItem[]> {
  return getOutbox(accountId)
}
