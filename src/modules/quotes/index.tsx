// CVEDR quote builder — items + quantities + prices → professional quote
// with profit % + VAT (Egypt default 14%, from project country), WhatsApp
// share, PDF (print) + Excel export (live formulas), import from BOQ,
// create certificate from quote. Self-contained: props only.
import { useMemo, useState } from 'react'
import { STRINGS } from './strings.ts'
import { downloadXlsx, type XlsxCell } from './xlsx.ts'

export interface QuoteItem {
  id: number
  desc: string
  qty: number
  unit: string
  unitPrice: number
}

export interface QuoteData {
  quoteNo: string
  client: string
  project: string
  date: string
  currency: string
  items: QuoteItem[]
  profitPct: number
  vatPct: number
  notes: string
  validityDays: number
}

export interface QuotesProps {
  lang?: string
  guest?: boolean
  project?: { name?: string; country?: string; currency?: string } | null
  /** BOQ items to import (wired by the integration phase). */
  initialItems?: QuoteItem[]
  onCreateCertificate?: (quote: QuoteData) => void
  onSave?: (quote: QuoteData) => void
}

type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

function resolveLang(p?: string): Lang {
  const l = (p ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'ar')) as Lang
  return ['ar', 'en', 'es', 'fr', 'hi'].includes(l) ? l : 'ar'
}

function defaultVat(country?: string): number {
  const c = (country ?? 'Egypt').toLowerCase()
  if (c.includes('egypt') || c.includes('مصر')) return 14
  if (c.includes('saudi') || c.includes('السعودية') || c.includes('uae') || c.includes('الإمارات')) return 15
  return 14
}

function defaultCurrency(country?: string): string {
  const c = (country ?? 'Egypt').toLowerCase()
  if (c.includes('saudi') || c.includes('السعودية')) return 'SAR'
  if (c.includes('uae') || c.includes('الإمارات')) return 'AED'
  return 'EGP'
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  font: 'inherit',
  padding: '0.45rem 0.6rem',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--card)',
  color: 'var(--text)',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.9rem',
  fontWeight: 600,
  marginBottom: '0.25rem',
}

const fmt = (n: number, d = 2) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d })

export function QuotesModule(props: QuotesProps) {
  const lang = resolveLang(props.lang)
  const t = STRINGS[lang]
  const country = props.project?.country ?? 'Egypt'
  const [quoteNo, setQuoteNo] = useState(() => `Q-${new Date().toISOString().slice(0, 10)}-01`)
  const [client, setClient] = useState('')
  const [projectName, setProjectName] = useState(props.project?.name ?? '')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [currency, setCurrency] = useState(props.project?.currency ?? defaultCurrency(country))
  const [items, setItems] = useState<QuoteItem[]>(props.initialItems ?? [])
  const [nextId, setNextId] = useState((props.initialItems?.length ?? 0) + 1)
  const [profitPct, setProfitPct] = useState(10)
  const [vatPct, setVatPct] = useState(defaultVat(country))
  const [notes, setNotes] = useState('')
  const [validityDays, setValidityDays] = useState(30)
  const [msg, setMsg] = useState('')

  const subtotal = useMemo(() => items.reduce((s, i) => s + i.qty * i.unitPrice, 0), [items])
  const profitAmount = (subtotal * profitPct) / 100
  const vatAmount = ((subtotal + profitAmount) * vatPct) / 100
  const grand = subtotal + profitAmount + vatAmount

  const quoteData = (): QuoteData => ({
    quoteNo, client, project: projectName, date, currency, items, profitPct, vatPct, notes, validityDays,
  })

  const updateItem = (id: number, patch: Partial<QuoteItem>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))

  const importBoq = () => {
    if (props.initialItems && props.initialItems.length > 0) {
      setItems((prev) => [...prev, ...props.initialItems!.map((it, k) => ({ ...it, id: nextId + k }))])
      setNextId((n) => n + (props.initialItems?.length ?? 0))
      setMsg(t.imported)
    }
  }

  const shareText = [
    `CVEDR — ${t.quoteTitle} ${quoteNo}`,
    `${t.client}: ${client || '—'} · ${t.project}: ${projectName || '—'} · ${t.date}: ${date}`,
    ...items.map((i, k) => `${k + 1}. ${i.desc} — ${fmt(i.qty)} ${i.unit} × ${fmt(i.unitPrice)} = ${fmt(i.qty * i.unitPrice, 0)} ${currency}`),
    `${t.subtotal}: ${fmt(subtotal, 0)} ${currency}`,
    `${t.profitAmount} (${profitPct}%): ${fmt(profitAmount, 0)} ${currency}`,
    `${t.vatAmount} (${vatPct}%): ${fmt(vatAmount, 0)} ${currency}`,
    `${t.grand}: ${fmt(grand, 0)} ${currency}`,
  ].join('\n')

  const exportExcel = () => {
    if (items.length === 0) {
      setMsg(t.noItems)
      return
    }
    const header: XlsxCell[] = [t.item, t.description, t.qty, t.unit, t.unitPrice, t.amount]
    const rows: XlsxCell[][] = [header]
    items.forEach((i, k) => {
      const r = k + 2
      rows.push([k + 1, i.desc, i.qty, i.unit, i.unitPrice, { f: `C${r}*E${r}`, v: i.qty * i.unitPrice }])
    })
    const last = items.length + 1
    const rSub = last + 1
    const rProf = last + 2
    const rVat = last + 3
    const rGrand = last + 4
    rows.push([t.subtotal, '', '', '', '', { f: `SUM(F2:F${last})`, v: subtotal }])
    rows.push([`${t.profitAmount} (${profitPct}%)`, '', '', '', '', { f: `F${rSub}*${profitPct}/100`, v: profitAmount }])
    rows.push([`${t.vatAmount} (${vatPct}%)`, '', '', '', '', { f: `(F${rSub}+F${rProf})*${vatPct}/100`, v: vatAmount }])
    rows.push([t.grand, '', '', '', '', { f: `F${rSub}+F${rProf}+F${rVat}`, v: grand }])
    void rGrand
    downloadXlsx(`cvedr-quote-${quoteNo}.xlsx`, [
      { name: t.quoteTitle, rows, wideCols: [1, 5] },
    ])
    setMsg('')
  }

  const printPdf = () => {
    if (items.length === 0) {
      setMsg(t.noItems)
      return
    }
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = items
      .map(
        (i, k) =>
          `<tr><td>${k + 1}</td><td>${i.desc}</td><td>${fmt(i.qty)}</td><td>${i.unit}</td><td>${fmt(i.unitPrice)}</td><td>${fmt(i.qty * i.unitPrice, 0)}</td></tr>`,
      )
      .join('')
    w.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${t.quoteTitle} ${quoteNo}</title><style>body{font-family:system-ui,Arial,sans-serif;margin:2rem;color:#1a2433}h1{color:#0b1f3a}table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{border:1px solid #999;padding:.4rem .6rem;text-align:start}th{background:#0b1f3a;color:#fff}.tot{font-weight:700}@media print{button{display:none}}</style></head><body><h1>CVEDR — ${t.quoteTitle}</h1><p>${t.quoteNo}: ${quoteNo} · ${t.date}: ${date}<br>${t.client}: ${client || '—'} · ${t.project}: ${projectName || '—'}</p><table><tr><th>${t.item}</th><th>${t.description}</th><th>${t.qty}</th><th>${t.unit}</th><th>${t.unitPrice}</th><th>${t.amount}</th></tr>${rowsHtml}</table><p class="tot">${t.subtotal}: ${fmt(subtotal, 0)} ${currency}<br>${t.profitAmount} (${profitPct}%): ${fmt(profitAmount, 0)} ${currency}<br>${t.vatAmount} (${vatPct}%): ${fmt(vatAmount, 0)} ${currency}<br>${t.grand}: ${fmt(grand, 0)} ${currency}</p>${notes ? `<p>${t.notes}: ${notes}</p>` : ''}<p>${t.validity}: ${validityDays} — CVEDR</p><button onclick="window.print()">🖨 ${t.printPdf}</button></body></html>`,
    )
    w.document.close()
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>{t.title}</h1>
      <p style={{ color: 'var(--muted)' }}>{t.subtitle}</p>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.exampleNote}</p>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
          <label><span style={labelStyle}>{t.quoteNo}</span><input style={inputStyle} value={quoteNo} onChange={(e) => setQuoteNo(e.target.value)} /></label>
          <label><span style={labelStyle}>{t.date}</span><input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label><span style={labelStyle}>{t.client}</span><input style={inputStyle} value={client} onChange={(e) => setClient(e.target.value)} /></label>
          <label><span style={labelStyle}>{t.project}</span><input style={inputStyle} value={projectName} onChange={(e) => setProjectName(e.target.value)} /></label>
          <label><span style={labelStyle}>{t.currency}</span>
            <select style={inputStyle} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['EGP', 'SAR', 'AED', 'USD', 'EUR'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label><span style={labelStyle}>{t.validity}</span><input type="number" style={inputStyle} value={validityDays} min={1} onChange={(e) => setValidityDays(Number(e.target.value))} /></label>
        </div>
      </div>

      {items.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.empty}</p>}
      {items.map((i) => (
        <div key={i.id} className="card" style={{ marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ flex: '2 1 200px' }}>
              <span style={labelStyle}>{t.description}</span>
              <input style={inputStyle} value={i.desc} onChange={(e) => updateItem(i.id, { desc: e.target.value })} />
            </label>
            <label style={{ flex: '0 0 80px' }}>
              <span style={labelStyle}>{t.qty}</span>
              <input type="number" style={inputStyle} value={i.qty} min={0} step={0.1} onChange={(e) => updateItem(i.id, { qty: Number(e.target.value) })} />
            </label>
            <label style={{ flex: '0 0 70px' }}>
              <span style={labelStyle}>{t.unit}</span>
              <input style={inputStyle} value={i.unit} onChange={(e) => updateItem(i.id, { unit: e.target.value })} />
            </label>
            <label style={{ flex: '0 0 110px' }}>
              <span style={labelStyle}>{t.unitPrice}</span>
              <input type="number" style={inputStyle} value={i.unitPrice} min={0} step={1} onChange={(e) => updateItem(i.id, { unitPrice: Number(e.target.value) })} />
            </label>
            <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }} dir="ltr">
              {fmt(i.qty * i.unitPrice, 0)} {currency}
            </span>
            <button type="button" onClick={() => setItems((prev) => prev.filter((x) => x.id !== i.id))}>
              {t.remove}
            </button>
          </div>
        </div>
      ))}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <button
          type="button"
          className="primary"
          onClick={() => {
            setItems((prev) => [...prev, { id: nextId, desc: '', qty: 1, unit: 'm²', unitPrice: 0 }])
            setNextId((n) => n + 1)
          }}
        >
          {t.addItem}
        </button>
        {props.initialItems && props.initialItems.length > 0 && (
          <button type="button" onClick={importBoq}>{t.importBoq}</button>
        )}
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
          <label><span style={labelStyle}>{t.profit}</span><input type="number" style={inputStyle} value={profitPct} min={0} step={1} onChange={(e) => setProfitPct(Number(e.target.value))} /></label>
          <label><span style={labelStyle}>{t.vat}</span><input type="number" style={inputStyle} value={vatPct} min={0} step={1} onChange={(e) => setVatPct(Number(e.target.value))} /></label>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0.5rem 0 0' }}>{t.vatDefault}</p>
        <ul style={{ margin: '0.75rem 0 0', paddingInlineStart: 0, listStyle: 'none' }}>
          <li style={{ display: 'flex', justifyContent: 'space-between' }}><span>{t.subtotal}</span><strong dir="ltr">{fmt(subtotal, 0)} {currency}</strong></li>
          <li style={{ display: 'flex', justifyContent: 'space-between' }}><span>{t.profitAmount} ({profitPct}%)</span><strong dir="ltr">{fmt(profitAmount, 0)} {currency}</strong></li>
          <li style={{ display: 'flex', justifyContent: 'space-between' }}><span>{t.vatAmount} ({vatPct}%)</span><strong dir="ltr">{fmt(vatAmount, 0)} {currency}</strong></li>
          <li style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '0.4rem', marginTop: '0.4rem' }}><span>{t.grand}</span><strong dir="ltr">{fmt(grand, 0)} {currency}</strong></li>
        </ul>
        <label style={{ display: 'block', marginTop: '0.75rem' }}>
          <span style={labelStyle}>{t.notes}</span>
          <input style={inputStyle} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noreferrer"
        >
          <button type="button" className="gold">{t.shareWa}</button>
        </a>
        <button type="button" onClick={printPdf}>{t.printPdf}</button>
        <button type="button" onClick={exportExcel}>{t.exportXl}</button>
        {props.onCreateCertificate && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (items.length === 0) {
                setMsg(t.noItems)
                return
              }
              props.onCreateCertificate!(quoteData())
              setMsg(t.certDone)
            }}
          >
            {t.createCert}
          </button>
        )}
        {props.onSave && (
          <button type="button" onClick={() => props.onSave!(quoteData())}>{t.save}</button>
        )}
      </div>
      {msg && <p style={{ color: 'var(--muted)' }}>{msg}</p>}
    </div>
  )
}

export const MODULE = {
  id: 'quotes',
  navSection: 'tools' as const,
  order: 11,
  titleKey: 'navQuotes',
  component: QuotesModule,
}
