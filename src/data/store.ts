// Local-first store. Data is keyed by accountId — per-account isolation is
// absolute. Guest data lives under accountId 'guest' and is wiped on logout
// / exit and after 24h. Every save persists locally first, then tries the
// server via the sync engine (server first, queue only on real fetch failure).

import { kv } from './idb.ts'
import { submit, dropFromOutbox, type SyncState } from './sync.ts'
import type {
  AnyRecord, BoqItem, Certificate, CollectionName, Project, Quote,
  Report, StockItem,
} from './types.ts'
import { nowISO, todayISO, uid } from './types.ts'

export const GUEST_ID = 'guest'
export const GUEST_TTL_MS = 24 * 60 * 60 * 1000

function key(accountId: string, collection: CollectionName): string {
  return `${accountId}:${collection}`
}

function keyMeta(accountId: string): string {
  return `${accountId}:meta`
}

export interface StoreSnapshot {
  projects: Project[]
  reports: Report[]
  stock: StockItem[]
  boq: BoqItem[]
  certificates: Certificate[]
  quotes: Quote[]
}

export const emptySnapshot: StoreSnapshot = {
  projects: [], reports: [], stock: [], boq: [], certificates: [], quotes: [],
}

type Listener = (snap: StoreSnapshot) => void

const listeners = new Set<Listener>()

function emit(snap: StoreSnapshot): void {
  listeners.forEach((fn) => fn(snap))
}

export function onStoreChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

async function loadCollection<T extends AnyRecord>(
  accountId: string, collection: CollectionName,
): Promise<T[]> {
  return (await kv.get<T[]>(key(accountId, collection))) ?? []
}

async function saveCollection<T extends AnyRecord>(
  accountId: string, collection: CollectionName, rows: T[],
): Promise<void> {
  await kv.set(key(accountId, collection), rows)
  await kv.set(keyMeta(accountId), { updatedAt: nowISO() })
}

class Store {
  accountId: string = GUEST_ID
  snapshot: StoreSnapshot = { ...emptySnapshot }
  loaded = false
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>()
  lastSync: Record<string, SyncState> = {}

  async init(accountId: string): Promise<StoreSnapshot> {
    this.accountId = accountId
    this.loaded = false
    if (accountId === GUEST_ID) {
      await this.wipeGuestIfExpired()
    }
    const [projects, reports, stock, boq, certificates, quotes] = await Promise.all([
      loadCollection<Project>(accountId, 'projects'),
      loadCollection<Report>(accountId, 'reports'),
      loadCollection<StockItem>(accountId, 'stock'),
      loadCollection<BoqItem>(accountId, 'boq'),
      loadCollection<Certificate>(accountId, 'certificates'),
      loadCollection<Quote>(accountId, 'quotes'),
    ])
    this.snapshot = { projects, reports, stock, boq, certificates, quotes }
    this.loaded = true
    emit(this.snapshot)
    return this.snapshot
  }

  /** Guest data older than 24h is wiped (SPEC: guest wiped on exit or after 24h). */
  async wipeGuestIfExpired(): Promise<boolean> {
    const meta = await kv.get<{ updatedAt: string }>(keyMeta(GUEST_ID))
    if (!meta) return false
    if (Date.now() - new Date(meta.updatedAt).getTime() > GUEST_TTL_MS) {
      await this.wipeAccount(GUEST_ID)
      return true
    }
    return false
  }

  async wipeAccount(accountId: string): Promise<void> {
    const collections: CollectionName[] = ['projects', 'reports', 'stock', 'boq', 'certificates', 'quotes']
    await Promise.all([
      ...collections.map((c) => kv.del(key(accountId, c))),
      kv.del(keyMeta(accountId)),
      kv.del(`${accountId}:outbox`),
    ])
    if (this.accountId === accountId) {
      this.snapshot = { ...emptySnapshot }
      emit(this.snapshot)
    }
  }

  private collectionOf(collection: CollectionName): AnyRecord[] {
    return this.snapshot[collection] as AnyRecord[]
  }

  private async persist(
    collection: CollectionName, rows: AnyRecord[], changed: AnyRecord | null,
  ): Promise<void> {
    await saveCollection(this.accountId, collection, rows)
    emit(this.snapshot)
    if (changed) {
      const res = await submit(this.accountId, collection, changed as unknown as Record<string, unknown>)
      this.lastSync[`${collection}:${changed.id}`] = res.state
    }
  }

  /** Debounced autosave for forms (e.g. the daily report editor). */
  autosave(collection: CollectionName, record: AnyRecord, ms = 800): void {
    const timerKey = `${collection}:${record.id}`
    const existing = this.saveTimers.get(timerKey)
    if (existing) clearTimeout(existing)
    this.saveTimers.set(timerKey, setTimeout(() => {
      void this.upsert(collection, record)
    }, ms))
  }

  async upsert<T extends AnyRecord>(collection: CollectionName, record: T): Promise<T> {
    const rows = this.collectionOf(collection) as T[]
    const idx = rows.findIndex((r) => r.id === record.id)
    const stamped = { ...record, updatedAt: nowISO() } as T
    if (idx >= 0) rows[idx] = stamped
    else rows.push(stamped)
    this.snapshot = { ...this.snapshot, [collection]: rows }
    await this.persist(collection, rows, stamped)
    return stamped
  }

  async remove(collection: CollectionName, id: string): Promise<void> {
    const rows = this.collectionOf(collection).filter((r) => r.id !== id)
    this.snapshot = { ...this.snapshot, [collection]: rows }
    await this.persist(collection, rows, null)
    await dropFromOutbox(this.accountId, collection, id)
  }

  // ---- Projects ----
  projects(): Project[] {
    return this.snapshot.projects
  }

  project(id: string): Project | undefined {
    return this.snapshot.projects.find((p) => p.id === id)
  }

  async saveProject(p: Project): Promise<Project> {
    return this.upsert('projects', p)
  }

  async deleteProject(id: string): Promise<void> {
    // Cascade: reports/stock/BOQ/certificates/quotes of the project go too.
    const reports = this.snapshot.reports.filter((r) => r.projectId !== id)
    const stock = this.snapshot.stock.filter((s) => s.projectId !== id)
    const boq = this.snapshot.boq.filter((b) => b.projectId !== id)
    const certs = this.snapshot.certificates.filter((c) => c.projectId !== id)
    const quotes = this.snapshot.quotes.filter((q) => q.projectId !== id)
    this.snapshot = { ...this.snapshot, reports, stock, boq, certificates: certs, quotes }
    await Promise.all([
      saveCollection(this.accountId, 'reports', reports),
      saveCollection(this.accountId, 'stock', stock),
      saveCollection(this.accountId, 'boq', boq),
      saveCollection(this.accountId, 'certificates', certs),
      saveCollection(this.accountId, 'quotes', quotes),
    ])
    await this.remove('projects', id)
  }

  // ---- Reports ----
  reportsFor(projectId: string): Report[] {
    return this.snapshot.reports
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
  }

  report(id: string): Report | undefined {
    return this.snapshot.reports.find((r) => r.id === id)
  }

  nextReportNumber(projectId: string): number {
    const nums = this.snapshot.reports
      .filter((r) => r.projectId === projectId)
      .map((r) => r.number)
    return nums.length ? Math.max(...nums) + 1 : 1
  }

  async saveReport(r: Report): Promise<Report> {
    return this.upsert('reports', r)
  }

  /** Approved / final reports are locked — corrections only as dated addenda. */
  isLocked(r: Report): boolean {
    return r.status === 'approved'
  }

  async addAddendum(reportId: string, by: string, text: string): Promise<Report | null> {
    const r = this.report(reportId)
    if (!r) return null
    const updated: Report = {
      ...r,
      addenda: [...r.addenda, { at: nowISO(), by, text }],
    }
    return this.upsert('reports', updated)
  }

  /** "Duplicate yesterday": copy the previous day's labour/crews into a new draft. */
  duplicateYesterday(projectId: string, date: string): Report | null {
    const prev = this.snapshot.reports
      .filter((r) => r.projectId === projectId && r.date < date)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0]
    if (!prev) return null
    const copy: Report = {
      ...prev,
      id: uid(),
      number: this.nextReportNumber(projectId),
      date,
      status: 'draft',
      rejectionReason: '',
      aiDraft: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
      addenda: [],
      signatures: [],
      labour: prev.labour.map((l) => ({ ...l, id: uid() })),
      equipment: prev.equipment.map((e) => ({ ...e, id: uid() })),
      materials: [],
      work: [],
      delays: [],
      inspections: [],
      photos: [],
      tomorrowPlan: '',
    }
    return copy
  }

  // ---- Stock / BOQ / certificates / quotes ----
  stockFor(projectId: string): StockItem[] {
    return this.snapshot.stock.filter((s) => s.projectId === projectId)
  }

  async saveStock(s: StockItem): Promise<StockItem> {
    return this.upsert('stock', s)
  }

  boqFor(projectId: string): BoqItem[] {
    return this.snapshot.boq.filter((b) => b.projectId === projectId)
  }

  async saveBoq(b: BoqItem): Promise<BoqItem> {
    return this.upsert('boq', b)
  }

  /** Whole-project quantity roll-up: planned vs done per BOQ item. */
  boqRollup(projectId: string): { planned: number; done: number; percent: number } {
    const items = this.boqFor(projectId)
    const planned = items.reduce((s, i) => s + i.qtyPlanned, 0)
    const done = items.reduce((s, i) => s + i.qtyDone, 0)
    return { planned, done, percent: planned > 0 ? Math.round((done / planned) * 100) : 0 }
  }

  certificatesFor(projectId: string): Certificate[] {
    return this.snapshot.certificates.filter((c) => c.projectId === projectId)
  }

  async saveCertificate(c: Certificate): Promise<Certificate> {
    return this.upsert('certificates', c)
  }

  quotes(): Quote[] {
    return this.snapshot.quotes
  }

  async saveQuote(q: Quote): Promise<Quote> {
    const subtotal = q.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
    const profitAmount = (subtotal * q.profitPct) / 100
    const vatAmount = ((subtotal + profitAmount) * q.vatRate) / 100
    const stamped: Quote = {
      ...q,
      subtotal,
      profitAmount,
      vatAmount,
      total: subtotal + profitAmount + vatAmount,
    }
    return this.upsert('quotes', stamped)
  }

  /** Create a payment certificate from a quote (SPEC §8). */
  certificateFromQuote(q: Quote, projectId: string, number: number): Certificate {
    return {
      id: uid(),
      accountId: this.accountId,
      projectId,
      number,
      date: todayISO(),
      boqItemIds: [],
      amount: q.subtotal + q.profitAmount,
      vatRate: q.vatRate,
      vatAmount: q.vatAmount,
      total: q.total,
      status: 'draft',
      createdAt: nowISO(),
    }
  }
}

export const store = new Store()
