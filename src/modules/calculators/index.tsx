// CVEDR calculators module — library (search + recents), per-calculator page,
// project roll-up and shoelace area. Self-contained: props only, localStorage
// only (recents). No imports from src/data/* or src/auth/*.
import { useEffect, useMemo, useState } from 'react'
import { CALC_DEFS, CATEGORIES } from './defs.ts'
import { STRINGS } from './strings.ts'
import {
  fmt,
  shoelaceArea,
  type CalcDef,
  type Lang,
  type ModuleProps,
  type ResultLine,
  type Vals,
  num,
} from './types.ts'

type Dict = Record<string, string>

function resolveLang(p?: string): Lang {
  const l = (p ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'ar')) as Lang
  return ['ar', 'en', 'es', 'fr', 'hi'].includes(l) ? l : 'ar'
}

const RECENTS_KEY = 'cvedr-calc-recents'

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function pushRecent(id: string) {
  try {
    const next = [id, ...loadRecents().filter((x) => x !== id)].slice(0, 8)
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable — ignore */
  }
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

function waLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Generic calculator page (formula, example, code refs, waste, price, attach, WhatsApp). */
function CalcPage({ def, t, onAttachToReport }: {
  def: CalcDef
  t: Dict
  onAttachToReport?: ModuleProps['onAttachToReport']
}) {
  const [vals, setVals] = useState<Vals>(() => {
    const init: Vals = {}
    for (const f of def.fields) init[f.key] = f.def
    return init
  })
  const [units, setUnits] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const f of def.fields) {
      if (f.unitOptions) init[f.key] = f.unitOptions[0].value
    }
    return init
  })
  const [attached, setAttached] = useState(false)

  // Base-unit values (unit selections convert to the base unit before computing).
  const baseVals = useMemo<Vals>(() => {
    const out: Vals = { ...vals }
    for (const f of def.fields) {
      if (f.type === 'number' && f.unitOptions) {
        const sel = units[f.key] ?? f.unitOptions[0].value
        const opt = f.unitOptions.find((o) => o.value === sel)
        const raw = vals[f.key]
        if (typeof raw === 'number' && opt) out[f.key] = raw * opt.factor
      }
    }
    return out
  }, [vals, units, def.fields])

  const lines: ResultLine[] = useMemo(() => {
    try {
      return def.compute(baseVals)
    } catch {
      return []
    }
  }, [def, baseVals])

  const primary = lines[def.primaryIndex ?? 0]
  const price = num(baseVals, 'price', 0)
  const cost = useMemo(() => {
    if (!def.priceLabelKey || price <= 0) return null
    const base =
      def.costFrom === 'field' && def.costField ? num(baseVals, def.costField, 0) : (primary?.value ?? 0)
    const divisor =
      def.priceLabelKey === 'in_price_ton' || def.priceLabelKey === 'in_price_1000' ? 1000 : 1
    return (base / divisor) * price
  }, [def, price, primary, baseVals])

  const setField = (key: string, value: number | string) => {
    setVals((prev) => ({ ...prev, [key]: value }))
    setAttached(false)
  }

  const attach = () => {
    if (!onAttachToReport || !primary) return
    const notes = lines
      .map((l) =>
        l.textKey
          ? `${t[l.labelKey] ?? l.labelKey}: ${t[l.textKey] ?? l.textKey}`
          : `${t[l.labelKey] ?? l.labelKey}: ${fmt(l.value, l.decimals ?? 2)} ${l.unit}`,
      )
      .join(' · ')
    onAttachToReport({
      activity: t[`c_${def.id}_title`] ?? def.id,
      qty: primary.value,
      unit: primary.unit,
      notes,
    })
    setAttached(true)
  }

  const shareText = [
    `CVEDR — ${t[`c_${def.id}_title`] ?? def.id}`,
    ...lines.map((l) =>
      l.textKey
        ? `${t[l.labelKey] ?? l.labelKey}: ${t[l.textKey] ?? l.textKey}`
        : `${t[l.labelKey] ?? l.labelKey}: ${fmt(l.value, l.decimals ?? 2)} ${l.unit}`,
    ),
    cost !== null ? `${t.costLine}: ${fmt(cost, 0)}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  if (!def.reviewed) {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>{t[`c_${def.id}_title`] ?? def.id}</h2>
        <p
          style={{
            background: '#fdf3d7',
            border: '1px solid var(--gold)',
            borderRadius: 8,
            padding: '0.75rem 1rem',
          }}
        >
          <strong>{t.pendingTitle}</strong>
          <br />
          {t.pendingNote}
        </p>
        <p style={{ color: 'var(--muted)' }}>{t.disclaimer}</p>
      </div>
    )
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>{t[`c_${def.id}_title`] ?? def.id}</h2>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: '0 0 0.5rem' }}>{t.howTitle}</h3>
        <ol style={{ margin: 0, paddingInlineStart: '1.25rem', color: 'var(--muted)' }}>
          <li>{t.how1}</li>
          <li>{t.how2}</li>
          <li>{t.how3}</li>
          <li>{t.how4}</li>
        </ol>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        {def.fields.map((f) => (
          <div key={f.key}>
            <label style={labelStyle} htmlFor={`calc-${def.id}-${f.key}`}>
              {t[f.labelKey] ?? f.labelKey}
              {f.key === 'price' ? ` (${t.priceNote})` : ''}
            </label>
            {f.type === 'select' ? (
              <select
                id={`calc-${def.id}-${f.key}`}
                style={inputStyle}
                value={String(vals[f.key] ?? '')}
                onChange={(e) => setField(f.key, e.target.value)}
              >
                {(f.options ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {t[o.labelKey] ?? o.value}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  id={`calc-${def.id}-${f.key}`}
                  type="number"
                  style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                  value={String(vals[f.key] ?? '')}
                  min={f.min}
                  step={f.step ?? 0.1}
                  onChange={(e) => setField(f.key, Number(e.target.value))}
                />
                {f.unitOptions ? (
                  <select
                    style={{ ...inputStyle, width: 'auto', flex: '0 0 auto' }}
                    value={units[f.key] ?? f.unitOptions[0].value}
                    onChange={(e) => setUnits((p) => ({ ...p, [f.key]: e.target.value }))}
                    aria-label={t[f.labelKey] ?? f.labelKey}
                  >
                    {f.unitOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.value}
                      </option>
                    ))}
                  </select>
                ) : f.unit ? (
                  <span style={{ alignSelf: 'center', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                    {f.unit}
                  </span>
                ) : null}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: '1rem', background: 'var(--navy)', color: '#fff' }}>
        <h3 style={{ margin: '0 0 0.5rem', color: 'var(--gold-light)' }}>{t.results}</h3>
        <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: 'none' }}>
          {lines.map((l, i) => (
            <li
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '1rem',
                padding: '0.35rem 0',
                borderTop: i === 0 ? 'none' : '1px solid rgba(255,255,255,0.15)',
                fontWeight: i === (def.primaryIndex ?? 0) ? 800 : 400,
              }}
            >
              <span>{t[l.labelKey] ?? l.labelKey}</span>
              <span dir="ltr">
                {l.textKey ? (t[l.textKey] ?? l.textKey) : `${fmt(l.value, l.decimals ?? 2)} ${l.unit}`}
              </span>
            </li>
          ))}
        </ul>
        {cost !== null && (
          <p style={{ margin: '0.75rem 0 0', borderTop: '1px solid rgba(255,255,255,0.25)', paddingTop: '0.5rem' }}>
            {t.costLine}: <strong dir="ltr">{fmt(cost, 0)}</strong>
            <br />
            <small style={{ color: '#c9d4e3' }}>{t.costHint}</small>
          </p>
        )}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
          {onAttachToReport && (
            <button type="button" className="gold" onClick={attach}>
              {t.attach}
            </button>
          )}
          <a href={waLink(shareText)} target="_blank" rel="noreferrer">
            <button type="button">{t.shareWa}</button>
          </a>
        </div>
        {attached && <p style={{ margin: '0.5rem 0 0', color: 'var(--gold-light)' }}>{t.attachDone}</p>}
        {!onAttachToReport && (
          <p style={{ margin: '0.5rem 0 0', color: '#c9d4e3', fontSize: '0.85rem' }}>{t.attachHint}</p>
        )}
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: '0 0 0.25rem' }}>{t.formula}</h3>
        <p style={{ margin: 0 }}>{t[`c_${def.id}_formula`]}</p>
        <h3 style={{ margin: '1rem 0 0.25rem' }}>{t.example}</h3>
        <p style={{ margin: 0 }}>{t[`c_${def.id}_example`]}</p>
        {def.codeRefs.length > 0 && (
          <p style={{ margin: '1rem 0 0', color: 'var(--muted)' }}>
            {t.codeRefs}: {def.codeRefs.join(' · ')}
          </p>
        )}
        {def.id === 'sptClass' && <p style={{ color: 'var(--muted)' }}>{t.spt_note}</p>}
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.disclaimer}</p>
    </div>
  )
}

/** Land area from X/Y coordinates (shoelace formula). */
function ShoelaceCalc({ t, onAttachToReport }: {
  t: Dict
  onAttachToReport?: ModuleProps['onAttachToReport']
}) {
  const [points, setPoints] = useState<{ x: number; y: number }[]>([
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 5 },
    { x: 0, y: 5 },
  ])
  const [attached, setAttached] = useState(false)
  const area = shoelaceArea(points)
  const feddan = area / 4200
  const qirat = area / 175

  const setPoint = (i: number, axis: 'x' | 'y', value: number) => {
    setPoints((prev) => prev.map((p, j) => (j === i ? { ...p, [axis]: value } : p)))
    setAttached(false)
  }
  const attach = () => {
    if (!onAttachToReport) return
    onAttachToReport({
      activity: t.c_shoelace_title,
      qty: area,
      unit: 'm²',
      notes: `${t.shoe_area}: ${fmt(area, 2)} m² · ${fmt(feddan, 3)} ${t.unit_feddan} · ${fmt(qirat, 2)} ${t.unit_qirat}`,
    })
    setAttached(true)
  }
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>{t.c_shoelace_title}</h2>
      <p style={{ color: 'var(--muted)' }}>{t.shoe_hint}</p>
      <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
        {points.map((p, i) => (
          <div key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ minWidth: '3rem', fontWeight: 700 }}>#{i + 1}</span>
            <label style={{ flex: 1 }}>
              {t.shoe_x}
              <input
                type="number"
                style={inputStyle}
                value={p.x}
                step={0.1}
                onChange={(e) => setPoint(i, 'x', Number(e.target.value))}
              />
            </label>
            <label style={{ flex: 1 }}>
              {t.shoe_y}
              <input
                type="number"
                style={inputStyle}
                value={p.y}
                step={0.1}
                onChange={(e) => setPoint(i, 'y', Number(e.target.value))}
              />
            </label>
            {points.length > 3 && (
              <button type="button" onClick={() => setPoints((prev) => prev.filter((_, j) => j !== i))}>
                {t.shoe_remove}
              </button>
            )}
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setPoints((prev) => [...prev, { x: 0, y: 0 }])}>
        {t.shoe_add}
      </button>
      <div className="card" style={{ marginTop: '1rem', background: 'var(--navy)', color: '#fff' }}>
        <h3 style={{ margin: '0 0 0.5rem', color: 'var(--gold-light)' }}>{t.shoe_area}</h3>
        <p style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }} dir="ltr">
          {fmt(area, 2)} m²
        </p>
        <p style={{ margin: '0.25rem 0 0' }} dir="ltr">
          {fmt(feddan, 3)} {t.unit_feddan} · {fmt(qirat, 2)} {t.unit_qirat}
        </p>
        <p style={{ margin: '0.5rem 0 0', color: '#c9d4e3', fontSize: '0.85rem' }}>{t.c_shoelace_example}</p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
          {onAttachToReport && (
            <button type="button" className="gold" onClick={attach}>
              {t.attach}
            </button>
          )}
          <a
            href={waLink(`CVEDR — ${t.c_shoelace_title}\n${t.shoe_area}: ${fmt(area, 2)} m²`)}
            target="_blank"
            rel="noreferrer"
          >
            <button type="button">{t.shareWa}</button>
          </a>
        </div>
        {attached && <p style={{ margin: '0.5rem 0 0', color: 'var(--gold-light)' }}>{t.attachDone}</p>}
      </div>
      <div className="card" style={{ marginTop: '1rem' }}>
        <h3 style={{ margin: '0 0 0.25rem' }}>{t.formula}</h3>
        <p style={{ margin: 0 }}>{t.c_shoelace_formula}</p>
      </div>
    </div>
  )
}

type RollupElementType =
  | 'footing' | 'column' | 'beam' | 'slab' | 'wall' | 'stair' | 'excavation' | 'backfill' | 'custom'

interface RollupElement {
  id: number
  type: RollupElementType
  name: string
  count: number
  length: number
  width: number
  height: number
  rebarKgPerM3: number
}

const ROLLUP_TYPES: RollupElementType[] = [
  'footing', 'column', 'beam', 'slab', 'wall', 'stair', 'excavation', 'backfill', 'custom',
]

/** Whole-project quantity roll-up: elements → concrete/formwork/rebar/excavation/backfill. */
function RollupCalc({ t, lang, onAttachToReport }: {
  t: Dict
  lang: Lang
  onAttachToReport?: ModuleProps['onAttachToReport']
}) {
  void lang
  const [elements, setElements] = useState<RollupElement[]>([
    { id: 1, type: 'slab', name: '', count: 1, length: 10, width: 5, height: 0.2, rebarKgPerM3: 100 },
    { id: 2, type: 'footing', name: '', count: 4, length: 2, width: 2, height: 0.6, rebarKgPerM3: 100 },
  ])
  const [nextId, setNextId] = useState(3)
  const [waste, setWaste] = useState({ concrete: 5, formwork: 5, rebar: 3, excavation: 0, backfill: 5 })
  const [prices, setPrices] = useState({ concrete: 0, formwork: 0, rebar: 0, excavation: 0, backfill: 0 })
  const [currency, setCurrency] = useState('EGP')
  const [tax, setTax] = useState(14)
  const [attached, setAttached] = useState(false)

  const updateEl = (id: number, patch: Partial<RollupElement>) =>
    setElements((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))

  const totals = useMemo(() => {
    let concrete = 0
    let formwork = 0
    let rebar = 0
    let excavation = 0
    let backfill = 0
    let masonry = 0
    for (const e of elements) {
      const vol = e.length * e.width * e.height * e.count
      if (e.type === 'footing' || e.type === 'column') {
        concrete += vol
        formwork += 2 * (e.length + e.width) * e.height * e.count
        rebar += vol * e.rebarKgPerM3
      } else if (e.type === 'beam') {
        concrete += vol
        formwork += (2 * e.height + e.width) * e.length * e.count
        rebar += vol * e.rebarKgPerM3
      } else if (e.type === 'slab') {
        concrete += vol
        formwork += e.length * e.width * e.count
        rebar += vol * e.rebarKgPerM3
      } else if (e.type === 'wall') {
        masonry += e.length * e.height * e.count
      } else if (e.type === 'stair') {
        concrete += vol
        formwork += e.length * e.width * e.count
        rebar += vol * e.rebarKgPerM3
      } else if (e.type === 'excavation') {
        excavation += vol
      } else if (e.type === 'backfill') {
        backfill += vol
      } else {
        concrete += vol
        rebar += vol * e.rebarKgPerM3
      }
    }
    const withWaste = (qty: number, w: number) => qty * (1 + w / 100)
    const rows = [
      { key: 'concrete', label: t.roll_concrete, qty: withWaste(concrete, waste.concrete), unit: 'm³', price: prices.concrete },
      { key: 'formwork', label: t.roll_formwork, qty: withWaste(formwork, waste.formwork), unit: 'm²', price: prices.formwork },
      { key: 'rebar', label: t.roll_rebar, qty: withWaste(rebar, waste.rebar), unit: 'kg', price: prices.rebar / 1000 },
      { key: 'excavation', label: t.roll_exc, qty: withWaste(excavation, waste.excavation), unit: 'm³', price: prices.excavation },
      { key: 'backfill', label: t.roll_back, qty: withWaste(backfill, waste.backfill), unit: 'm³', price: prices.backfill },
    ]
    const priced = rows.filter((r) => r.price > 0)
    const subtotal = priced.reduce((s, r) => s + r.qty * r.price, 0)
    return { rows, masonry, subtotal, partial: priced.length < rows.filter((r) => r.qty > 0).length, concrete }
  }, [elements, waste, prices, t])

  const taxAmount = (totals.subtotal * tax) / 100
  const grand = totals.subtotal + taxAmount

  const attach = () => {
    if (!onAttachToReport) return
    const notes = totals.rows
      .map((r) => `${r.label}: ${fmt(r.qty, 2)} ${r.unit}`)
      .join(' · ')
    onAttachToReport({
      activity: t.c_rollup_title,
      qty: totals.concrete,
      unit: 'm³',
      notes,
    })
    setAttached(true)
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>{t.c_rollup_title}</h2>
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: '0 0 0.25rem' }}>{t.formula}</h3>
        <p style={{ margin: 0 }}>{t.c_rollup_formula}</p>
        <p style={{ margin: '0.5rem 0 0', color: 'var(--muted)' }}>{t.c_rollup_example}</p>
      </div>

      {elements.map((e) => (
        <div key={e.id} className="card" style={{ marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ flex: '1 1 140px' }}>
              <span style={labelStyle}>{t.roll_type}</span>
              <select style={inputStyle} value={e.type} onChange={(ev) => updateEl(e.id, { type: ev.target.value as RollupElementType })}>
                {ROLLUP_TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t['roll_' + (ty === 'excavation' ? 'exc' : ty === 'backfill' ? 'back' : ty)] ?? ty}
                    {ty === 'wall' ? ` (${t.cat_masonry})` : ''}
                    {ty === 'stair' ? ` (${t.cat_finishing})` : ''}
                    {ty === 'custom' ? ` (${t.all})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ flex: '1 1 120px' }}>
              <span style={labelStyle}>{t.roll_element}</span>
              <input
                style={inputStyle}
                value={e.name}
                placeholder={t['roll_' + (e.type === 'excavation' ? 'exc' : e.type === 'backfill' ? 'back' : e.type)] ?? e.type}
                onChange={(ev) => updateEl(e.id, { name: ev.target.value })}
              />
            </label>
            <label style={{ flex: '0 0 70px' }}>
              <span style={labelStyle}>{t.in_count}</span>
              <input type="number" style={inputStyle} value={e.count} min={1} step={1} onChange={(ev) => updateEl(e.id, { count: Number(ev.target.value) })} />
            </label>
            <label style={{ flex: '0 0 80px' }}>
              <span style={labelStyle}>{t.in_length} (m)</span>
              <input type="number" style={inputStyle} value={e.length} min={0} step={0.1} onChange={(ev) => updateEl(e.id, { length: Number(ev.target.value) })} />
            </label>
            <label style={{ flex: '0 0 80px' }}>
              <span style={labelStyle}>{t.in_width} (m)</span>
              <input type="number" style={inputStyle} value={e.width} min={0} step={0.1} onChange={(ev) => updateEl(e.id, { width: Number(ev.target.value) })} />
            </label>
            <label style={{ flex: '0 0 80px' }}>
              <span style={labelStyle}>{t.in_height} (m)</span>
              <input type="number" style={inputStyle} value={e.height} min={0} step={0.1} onChange={(ev) => updateEl(e.id, { height: Number(ev.target.value) })} />
            </label>
            <button type="button" onClick={() => setElements((prev) => prev.filter((x) => x.id !== e.id))}>
              {t.roll_remove}
            </button>
          </div>
        </div>
      ))}
      {elements.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.roll_empty}</p>}
      <button
        type="button"
        className="primary"
        onClick={() => {
          setElements((prev) => [...prev, { id: nextId, type: 'slab', name: '', count: 1, length: 5, width: 4, height: 0.2, rebarKgPerM3: 100 }])
          setNextId((n) => n + 1)
        }}
      >
        {t.roll_add}
      </button>

      <div className="card" style={{ marginTop: '1rem' }}>
        <h3 style={{ margin: '0 0 0.5rem' }}>{t.in_waste} / {t.roll_unitPrice}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
          {totals.rows.map((r) => (
            <div key={r.key}>
              <span style={labelStyle}>{r.label}</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  type="number"
                  style={inputStyle}
                  aria-label={`${r.label} — ${t.in_waste}`}
                  value={waste[r.key as keyof typeof waste]}
                  min={0}
                  step={1}
                  onChange={(ev) => setWaste((p) => ({ ...p, [r.key]: Number(ev.target.value) }))}
                />
                <input
                  type="number"
                  style={inputStyle}
                  aria-label={`${r.label} — ${t.roll_unitPrice}`}
                  value={prices[r.key as keyof typeof prices]}
                  min={0}
                  step={1}
                  onChange={(ev) => setPrices((p) => ({ ...p, [r.key]: Number(ev.target.value) }))}
                />
              </div>
              <small style={{ color: 'var(--muted)' }}>
                {t.in_waste} % / {t.roll_unitPrice} ({r.key === 'rebar' ? `${t.in_price_ton}` : currency})
              </small>
            </div>
          ))}
          <div>
            <span style={labelStyle}>{t.roll_currency}</span>
            <select style={inputStyle} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['EGP', 'SAR', 'USD', 'EUR', 'AED'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <span style={labelStyle}>{t.roll_tax}</span>
            <input type="number" style={inputStyle} value={tax} min={0} step={1} onChange={(e) => setTax(Number(e.target.value))} />
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '1rem', background: 'var(--navy)', color: '#fff' }}>
        <h3 style={{ margin: '0 0 0.5rem', color: 'var(--gold-light)' }}>{t.roll_total}</h3>
        <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: 'none' }}>
          {totals.rows.map((r) => (
            <li key={r.key} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.3rem 0' }}>
              <span>{r.label}</span>
              <span dir="ltr">
                {fmt(r.qty, 2)} {r.unit}
                {r.price > 0 ? ` — ${fmt(r.qty * r.price, 0)} ${currency}` : ''}
              </span>
            </li>
          ))}
          {totals.masonry > 0 && (
            <li style={{ display: 'flex', justifyContent: 'space-between', padding: '0.3rem 0' }}>
              <span>{t.cat_masonry}</span>
              <span dir="ltr">{fmt(totals.masonry, 2)} m²</span>
            </li>
          )}
        </ul>
        <p style={{ borderTop: '1px solid rgba(255,255,255,0.25)', paddingTop: '0.5rem', margin: '0.5rem 0 0' }}>
          {t.roll_subtotal}: <strong dir="ltr">{fmt(totals.subtotal, 0)} {currency}</strong>
          <br />
          {t.roll_taxAmount} ({tax}%): <strong dir="ltr">{fmt(taxAmount, 0)} {currency}</strong>
          <br />
          {t.roll_grand}: <strong dir="ltr">{fmt(grand, 0)} {currency}</strong>
        </p>
        {totals.partial && (
          <p style={{ margin: '0.5rem 0 0', color: 'var(--gold-light)' }}>⚠ {t.partialNote}</p>
        )}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
          {onAttachToReport && (
            <button type="button" className="gold" onClick={attach}>
              {t.attach}
            </button>
          )}
          <a
            href={waLink(
              `CVEDR — ${t.c_rollup_title}\n${totals.rows.map((r) => `${r.label}: ${fmt(r.qty, 2)} ${r.unit}`).join('\n')}\n${t.roll_grand}: ${fmt(grand, 0)} ${currency}`,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <button type="button">{t.shareWa}</button>
          </a>
        </div>
        {attached && <p style={{ margin: '0.5rem 0 0', color: 'var(--gold-light)' }}>{t.attachDone}</p>}
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.disclaimer}</p>
    </div>
  )
}

export function CalculatorsModule(props: ModuleProps) {
  const lang = resolveLang(props.lang)
  const t = STRINGS[lang]
  const [openId, setOpenId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [recents, setRecents] = useState<string[]>(() => loadRecents())

  useEffect(() => {
    if (openId) {
      pushRecent(openId)
      setRecents(loadRecents())
    }
  }, [openId])

  const def = openId ? CALC_DEFS.find((d) => d.id === openId) : undefined

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CALC_DEFS.filter((d) => {
      if (cat !== 'all' && d.cat !== cat) return false
      if (!q) return true
      const title = (t[`c_${d.id}_title`] ?? d.id).toLowerCase()
      return title.includes(q) || d.id.toLowerCase().includes(q)
    })
  }, [query, cat, t])

  const recentDefs = recents
    .map((id) => CALC_DEFS.find((d) => d.id === id))
    .filter((d): d is CalcDef => Boolean(d))

  if (def) {
    return (
      <div>
        <button type="button" onClick={() => setOpenId(null)} style={{ marginBottom: '1rem' }}>
          {t.back}
        </button>
        {def.custom === 'shoelace' ? (
          <ShoelaceCalc t={t} onAttachToReport={props.onAttachToReport} />
        ) : def.custom === 'rollup' ? (
          <RollupCalc t={t} lang={lang} onAttachToReport={props.onAttachToReport} />
        ) : (
          <CalcPage def={def} t={t} onAttachToReport={props.onAttachToReport} />
        )}
      </div>
    )
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>{t.title}</h1>
      <p style={{ color: 'var(--muted)' }}>{t.subtitle}</p>
      <input
        type="search"
        style={{ ...inputStyle, marginBottom: '0.75rem' }}
        placeholder={t.searchPh}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t.search}
      />
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <button type="button" className={cat === 'all' ? 'gold' : undefined} onClick={() => setCat('all')}>
          {t.all}
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={cat === c ? 'gold' : undefined}
            onClick={() => setCat(c)}
          >
            {t[`cat_${c}`] ?? c}
          </button>
        ))}
      </div>

      {recentDefs.length > 0 && query === '' && cat === 'all' && (
        <div style={{ marginBottom: '1rem' }}>
          <h3 style={{ margin: '0 0 0.5rem' }}>{t.recent}</h3>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {recentDefs.map((d) => (
              <button key={d.id} type="button" onClick={() => setOpenId(d.id)}>
                {t[`c_${d.id}_title`] ?? d.id}
              </button>
            ))}
          </div>
        </div>
      )}

      {filtered.length === 0 && <p style={{ color: 'var(--muted)' }}>{t.noResults}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
        {filtered.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setOpenId(d.id)}
            style={{ textAlign: 'start', padding: '0.75rem 1rem', background: 'var(--card)' }}
          >
            <div style={{ fontWeight: 700 }}>{t[`c_${d.id}_title`] ?? d.id}</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{t[`cat_${d.cat}`] ?? d.cat}</div>
            {!d.reviewed && (
              <div style={{ fontSize: '0.85rem', color: 'var(--danger)', fontWeight: 700, marginTop: '0.25rem' }}>
                ⏸ {t.pendingTitle}
              </div>
            )}
            {d.codeRefs.length > 0 && (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{d.codeRefs.join(' · ')}</div>
            )}
          </button>
        ))}
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: '1rem' }}>{t.disclaimer}</p>
    </div>
  )
}

export const MODULE = {
  id: 'calculators',
  navSection: 'tools' as const,
  order: 10,
  titleKey: 'navCalculators',
  component: CalculatorsModule,
}
