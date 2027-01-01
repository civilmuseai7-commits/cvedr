// Stock / BOQ / payment certificates page (per project).
// Stock: cement bags, steel t, RMC m³ with low-stock flags.
// BOQ: items with progress vs plan + whole-project roll-up.
// Certificates: Egyptian-style, amount + VAT (country tax rate) = total.
import { useState } from 'react'
import type { Dict } from '../i18n/index.ts'
import type { BoqItem, Certificate, Project, StockItem } from '../data/types.ts'
import { nowISO, todayISO, uid } from '../data/types.ts'
import { countryDefaults } from '../data/countries.ts'
import { store } from '../data/store.ts'

const inputStyle: React.CSSProperties = { display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '0.5rem' }

interface Props {
  t: Dict
  accountId: string
  project: Project
}

export default function StockPage({ t, accountId, project }: Props) {
  const [, force] = useState(0)
  const refresh = () => force((n) => n + 1)
  const stock = store.stockFor(project.id)
  const boq = store.boqFor(project.id)
  const certs = store.certificatesFor(project.id)
  const rollup = store.boqRollup(project.id)
  const tax = countryDefaults(project.country)
  const [stockName, setStockName] = useState('')
  const [stockUnit, setStockUnit] = useState('')
  const [stockBal, setStockBal] = useState('')
  const [stockLow, setStockLow] = useState('')
  const [boqCode, setBoqCode] = useState('')
  const [boqDesc, setBoqDesc] = useState('')
  const [boqUnit, setBoqUnit] = useState('')
  const [boqPlan, setBoqPlan] = useState('')
  const [boqDone, setBoqDone] = useState('')
  const [boqRate, setBoqRate] = useState('')

  async function addStock() {
    if (!stockName.trim()) return
    const item: StockItem = {
      id: uid(), accountId, projectId: project.id,
      name: stockName.trim(), unit: stockUnit.trim() || '—',
      balance: Number(stockBal) || 0, lowAt: Number(stockLow) || 0, updatedAt: nowISO(),
    }
    await store.saveStock(item)
    setStockName(''); setStockUnit(''); setStockBal(''); setStockLow('')
    refresh()
  }

  async function addBoq() {
    if (!boqDesc.trim()) return
    const item: BoqItem = {
      id: uid(), accountId, projectId: project.id,
      code: boqCode.trim(), description: boqDesc.trim(), unit: boqUnit.trim() || '—',
      qtyPlanned: Number(boqPlan) || 0, qtyDone: Number(boqDone) || 0,
      rate: Number(boqRate) || 0, updatedAt: nowISO(),
    }
    await store.saveBoq(item)
    setBoqCode(''); setBoqDesc(''); setBoqUnit(''); setBoqPlan(''); setBoqDone(''); setBoqRate('')
    refresh()
  }

  async function addCertificate() {
    const amount = boq.reduce((s, b) => s + b.qtyDone * b.rate, 0)
    const vatAmount = amount * tax.taxRate
    const number = certs.length ? Math.max(...certs.map((c) => c.number)) + 1 : 1
    const cert: Certificate = {
      id: uid(), accountId, projectId: project.id, number, date: todayISO(),
      boqItemIds: boq.map((b) => b.id), amount, vatRate: tax.taxRate,
      vatAmount, total: amount + vatAmount, status: 'draft', createdAt: nowISO(),
    }
    await store.saveCertificate(cert)
    refresh()
  }

  return (
    <div>
      <h2>{t.stockTitle}</h2>
      {stock.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.stockEmpty}</p>}
      {stock.map((s) => (
        <div key={s.id} className="card" style={{ marginBottom: '0.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <strong>{s.name}</strong>
          <span>{s.balance} {s.unit}</span>
          {s.balance <= s.lowAt && <span style={{ color: 'var(--danger)', fontWeight: 700 }}>{t.stockLow}</span>}
          <span style={{ color: 'var(--muted)' }}>{t.stockLowAt}: {s.lowAt}</span>
          <button type="button" onClick={() => { void store.remove('stock', s.id).then(refresh) }}>{t.delete}</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
        <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.stockItem}<input value={stockName} onChange={(e) => setStockName(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 80 }}>{t.stockUnit}<input value={stockUnit} onChange={(e) => setStockUnit(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.stockBalance}<input type="number" value={stockBal} onChange={(e) => setStockBal(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.stockLowAt}<input type="number" value={stockLow} onChange={(e) => setStockLow(e.target.value)} style={inputStyle} /></label>
        <button type="button" className="primary" onClick={() => void addStock()}>{t.add}</button>
      </div>

      <h2 style={{ marginTop: '1.5rem' }}>{t.boqTitle}</h2>
      <p>{t.boqRollup}: {rollup.done} / {rollup.planned} — {rollup.percent}%</p>
      {boq.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.boqEmpty}</p>}
      {boq.map((b) => (
        <div key={b.id} className="card" style={{ marginBottom: '0.5rem' }}>
          <strong>{b.code} — {b.description}</strong>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span>{t.boqQtyPlan}: {b.qtyPlanned} {b.unit}</span>
            <span>{t.boqQtyDone}: {b.qtyDone} {b.unit}</span>
            <span>{t.boqProgress}: {b.qtyPlanned > 0 ? Math.round((b.qtyDone / b.qtyPlanned) * 100) : 0}%</span>
            <span>{t.boqRate}: {b.rate} {tax.currency}</span>
            <button type="button" onClick={() => { void store.remove('boq', b.id).then(refresh) }}>{t.delete}</button>
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.boqCode}<input value={boqCode} onChange={(e) => setBoqCode(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 2, minWidth: 160 }}>{t.boqDesc}<input value={boqDesc} onChange={(e) => setBoqDesc(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 70 }}>{t.unit}<input value={boqUnit} onChange={(e) => setBoqUnit(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.boqQtyPlan}<input type="number" value={boqPlan} onChange={(e) => setBoqPlan(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.boqQtyDone}<input type="number" value={boqDone} onChange={(e) => setBoqDone(e.target.value)} style={inputStyle} /></label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 90 }}>{t.boqRate}<input type="number" value={boqRate} onChange={(e) => setBoqRate(e.target.value)} style={inputStyle} /></label>
        <button type="button" className="primary" onClick={() => void addBoq()}>{t.add}</button>
      </div>

      <h2 style={{ marginTop: '1.5rem' }}>{t.certTitle}</h2>
      {certs.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.certEmpty}</p>}
      {certs.map((c) => (
        <div key={c.id} className="card" style={{ marginBottom: '0.5rem' }}>
          <strong>{t.certNumber} {c.number}</strong> — {c.date} · {t[c.status === 'draft' ? 'certDraft' : c.status === 'issued' ? 'certIssued' : 'certPaid']}
          <p style={{ margin: '0.25rem 0' }}>
            {t.certAmount}: {c.amount.toLocaleString()} {tax.currency} · {t.certVat} ({Math.round(c.vatRate * 100)}%): {c.vatAmount.toLocaleString()} · <strong>{t.certTotal}: {c.total.toLocaleString()} {tax.currency}</strong>
          </p>
        </div>
      ))}
      <button type="button" className="gold" onClick={() => void addCertificate()} disabled={boq.length === 0}>
        {t.certFromQuote}
      </button>
    </div>
  )
}
