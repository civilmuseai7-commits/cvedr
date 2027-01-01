// Quote builder: items + quantities + prices → professional quote with
// profit % + tax, WhatsApp share, and create-certificate-from-quote.
// Verified example (SPEC §7): 35,000 + 10% profit + 14% VAT = 43,890.
import { useState } from 'react'
import type { Dict, Lang } from '../i18n/index.ts'
import type { Project, Quote, QuoteItem } from '../data/types.ts'
import { nowISO, todayISO, uid } from '../data/types.ts'
import { countryDefaults } from '../data/countries.ts'
import { store } from '../data/store.ts'

const inputStyle: React.CSSProperties = { display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '0.5rem' }

interface Props {
  t: Dict
  lang: Lang
  accountId: string
  projects: Project[]
}

export default function QuotesPage({ t, lang, accountId, projects }: Props) {
  const [, force] = useState(0)
  const refresh = () => force((n) => n + 1)
  const quotes = store.quotes()
  const [editing, setEditing] = useState<Quote | null>(null)

  function newQuote() {
    const project = projects[0] ?? null
    const tax = project ? countryDefaults(project.country) : countryDefaults('EG')
    setEditing({
      id: uid(), accountId, projectId: project?.id ?? null,
      title: '', client: '', date: todayISO(), items: [],
      profitPct: 10, vatRate: tax.taxRate * 100,
      subtotal: 0, profitAmount: 0, vatAmount: 0, total: 0,
      status: 'draft', createdAt: nowISO(),
    })
  }

  async function saveQuote(q: Quote) {
    await store.saveQuote(q)
    setEditing(null)
    refresh()
  }

  async function importFromBoq(q: Quote) {
    if (!q.projectId) return
    const items: QuoteItem[] = store.boqFor(q.projectId).map((b) => ({
      id: uid(), description: `${b.code} — ${b.description}`,
      quantity: b.qtyPlanned, unit: b.unit, unitPrice: b.rate,
    }))
    setEditing({ ...q, items })
  }

  if (editing) {
    return <QuoteForm t={t} lang={lang} quote={editing} projects={projects} onSave={(q) => void saveQuote(q)} onCancel={() => setEditing(null)} onImport={() => void importFromBoq(editing)} />
  }

  return (
    <div>
      <h2>{t.quoteTitle}</h2>
      <button type="button" className="primary" onClick={newQuote}>{t.quoteNew}</button>
      {quotes.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.quoteEmpty}</p>}
      {quotes.map((q) => {
        const project = projects.find((p) => p.id === q.projectId) ?? null
        const tax = project ? countryDefaults(project.country) : countryDefaults('EG')
        return (
          <div key={q.id} className="card" style={{ marginTop: '0.75rem' }}>
            <strong>{q.title || '—'}</strong> — {q.client} · {q.date}
            <p style={{ margin: '0.25rem 0' }}>
              {t.quoteSubtotal}: {q.subtotal.toLocaleString()} {tax.currency} · {t.quoteProfit}: {q.profitPct}% · {t.quoteVat}: {q.vatRate}% · <strong>{t.quoteTotal}: {q.total.toLocaleString()} {tax.currency}</strong>
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setEditing(q)}>{t.edit}</button>
              <a href={whatsappShareUrlForQuote(q, tax.currency, lang)} target="_blank" rel="noreferrer">
                <button type="button">{t.expWhatsApp}</button>
              </a>
              {q.projectId && (
                <button type="button" onClick={() => {
                  const certs = store.certificatesFor(q.projectId as string)
                  const number = certs.length ? Math.max(...certs.map((c) => c.number)) + 1 : 1
                  void store.saveCertificate(store.certificateFromQuote(q, q.projectId as string, number)).then(refresh)
                }}>{t.certFromQuote}</button>
              )}
              <button type="button" onClick={() => { void store.remove('quotes', q.id).then(refresh) }}>{t.delete}</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function whatsappShareUrlForQuote(q: Quote, currency: string, lang: Lang): string {
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const lines = [
    `CVEDR — ${L('عرض سعر', 'Quote')}: ${q.title}`,
    `${L('العميل', 'Client')}: ${q.client}`,
    ...q.items.map((i) => `• ${i.description}: ${i.quantity} ${i.unit} × ${i.unitPrice} = ${(i.quantity * i.unitPrice).toLocaleString()} ${currency}`),
    `${L('المجموع الفرعي', 'Subtotal')}: ${q.subtotal.toLocaleString()} ${currency}`,
    `${L('الربح', 'Profit')} (${q.profitPct}%): ${q.profitAmount.toLocaleString()} ${currency}`,
    `${L('الضريبة', 'Tax')} (${q.vatRate}%): ${q.vatAmount.toLocaleString()} ${currency}`,
    `${L('الإجمالي', 'Total')}: ${q.total.toLocaleString()} ${currency}`,
  ]
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
}

function QuoteForm({ t, quote, projects, onSave, onCancel, onImport }: {
  t: Dict; lang: Lang; quote: Quote; projects: Project[];
  onSave: (q: Quote) => void; onCancel: () => void; onImport: () => void;
}) {
  const [q, setQ] = useState<Quote>(quote)
  const tax = q.projectId ? countryDefaults(projects.find((p) => p.id === q.projectId)?.country ?? 'EG') : countryDefaults('EG')

  return (
    <div className="card">
      <h2>{t.quoteNew}</h2>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <label style={{ ...labelStyle, flex: 2, minWidth: 180 }}>{t.name}<input value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.quoteClient}<input value={q.client} onChange={(e) => setQ({ ...q, client: e.target.value })} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repProject}
          <select value={q.projectId ?? ''} onChange={(e) => setQ({ ...q, projectId: e.target.value || null })} style={inputStyle}>
            <option value="">—</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>{t.date}<input type="date" value={q.date} onChange={(e) => setQ({ ...q, date: e.target.value })} style={inputStyle} /></label>
      </div>
      {q.projectId && <button type="button" onClick={onImport}>{t.quoteFromBoq}</button>}
      {q.items.map((item, i) => (
        <div key={item.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem', alignItems: 'end', border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem', marginTop: '0.5rem' }}>
          <label style={labelStyle}>{t.boqDesc}<input value={item.description} onChange={(e) => setQ({ ...q, items: q.items.map((x, j) => j === i ? { ...x, description: e.target.value } : x) })} style={inputStyle} /></label>
          <label style={labelStyle}>{t.quantity}<input type="number" min="0" step="any" value={item.quantity} onChange={(e) => setQ({ ...q, items: q.items.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x) })} style={inputStyle} /></label>
          <label style={labelStyle}>{t.unit}<input value={item.unit} onChange={(e) => setQ({ ...q, items: q.items.map((x, j) => j === i ? { ...x, unit: e.target.value } : x) })} style={inputStyle} /></label>
          <label style={labelStyle}>{t.boqRate}<input type="number" min="0" step="any" value={item.unitPrice} onChange={(e) => setQ({ ...q, items: q.items.map((x, j) => j === i ? { ...x, unitPrice: Number(e.target.value) } : x) })} style={inputStyle} /></label>
          <button type="button" onClick={() => setQ({ ...q, items: q.items.filter((_, j) => j !== i) })}>{t.remove}</button>
        </div>
      ))}
      <button type="button" style={{ marginTop: '0.5rem' }} onClick={() => setQ({ ...q, items: [...q.items, { id: uid(), description: '', quantity: 1, unit: '', unitPrice: 0 }] })}>{t.addRow}</button>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
        <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>{t.quoteProfit}<input type="number" min="0" value={q.profitPct} onChange={(e) => setQ({ ...q, profitPct: Number(e.target.value) })} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>{t.quoteVat}<input type="number" min="0" value={q.vatRate} onChange={(e) => setQ({ ...q, vatRate: Number(e.target.value) })} style={inputStyle} /></label>
      </div>
      <p>
        {t.quoteSubtotal}: {(q.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)).toLocaleString()} {tax.currency}
      </p>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" className="primary" onClick={() => onSave(q)}>{t.save}</button>
        <button type="button" onClick={onCancel}>{t.cancel}</button>
      </div>
    </div>
  )
}
