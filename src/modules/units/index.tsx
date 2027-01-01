// CVEDR units module — regional units converter (m² / hectare / feddan /
// qirat / sahm / donum), land area from X/Y coordinates (shoelace formula),
// and the project land area shown in its written unit.
// Self-contained: props only, no imports from src/data/* or src/auth/*.
import { useMemo, useState } from 'react'
import { HabitCard } from './habit.tsx'
import { STRINGS } from './strings.ts'

type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

function resolveLang(p?: string): Lang {
  const l = (p ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'ar')) as Lang
  return ['ar', 'en', 'es', 'fr', 'hi'].includes(l) ? l : 'ar'
}

const LAND_UNITS: { key: string; m2: number }[] = [
  { key: 'm2', m2: 1 },
  { key: 'hectare', m2: 10000 },
  { key: 'feddan', m2: 4200 },
  { key: 'qirat', m2: 175 },
  { key: 'sahm', m2: 175 / 24 },
  { key: 'donum', m2: 1000 },
]

const fmt = (n: number, d = 3) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d })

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

export interface UnitsProps {
  lang?: string
  /** Project whose land area is shown in its written unit. */
  project?: { name?: string; landAreaM2?: number; landUnit?: string } | null
  onWriteReport?: () => void
}

export function UnitsModule(props: UnitsProps) {
  const lang = resolveLang(props.lang)
  const t = STRINGS[lang]
  const [value, setValue] = useState(4200)
  const [from, setFrom] = useState('m2')
  const [points, setPoints] = useState<{ x: number; y: number }[]>([
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 5 },
    { x: 0, y: 5 },
  ])

  const m2 = useMemo(() => {
    const u = LAND_UNITS.find((x) => x.key === from) ?? LAND_UNITS[0]
    return value * u.m2
  }, [value, from])

  const area = useMemo(() => {
    if (points.length < 3) return 0
    let s = 0
    for (let i = 0; i < points.length; i++) {
      const a = points[i]
      const b = points[(i + 1) % points.length]
      s += a.x * b.y - b.x * a.y
    }
    return Math.abs(s) / 2
  }, [points])

  const setPoint = (i: number, axis: 'x' | 'y', v: number) =>
    setPoints((prev) => prev.map((p, j) => (j === i ? { ...p, [axis]: v } : p)))

  const project = props.project
  const projectUnit = project?.landUnit ?? 'm2'
  const projectUnitDef = LAND_UNITS.find((u) => u.key === projectUnit) ?? LAND_UNITS[0]

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>{t.title}</h1>
      <p style={{ color: 'var(--muted)' }}>{t.subtitle}</p>

      {project && typeof project.landAreaM2 === 'number' && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: '0 0 0.25rem' }}>{t.projectLand}</h2>
          <p style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }} dir="ltr">
            {fmt(project.landAreaM2 / projectUnitDef.m2, 3)} {t[`unit_${projectUnitDef.key}`] ?? projectUnitDef.key}
            {' '}· {fmt(project.landAreaM2, 2)} m²
          </p>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--muted)', fontSize: '0.9rem' }}>{t.projectLandHint}</p>
        </div>
      )}
      {!project && <p style={{ color: 'var(--muted)' }}>{t.noProject}</p>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: '0 0 0.5rem' }}>{t.converter}</h2>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          <label style={{ flex: '1 1 140px' }}>
            <span style={labelStyle}>{t.value}</span>
            <input type="number" style={inputStyle} value={value} min={0} step={1} onChange={(e) => setValue(Number(e.target.value))} />
          </label>
          <label style={{ flex: '1 1 140px' }}>
            <span style={labelStyle}>{t.fromUnit}</span>
            <select style={inputStyle} value={from} onChange={(e) => setFrom(e.target.value)}>
              {LAND_UNITS.map((u) => (
                <option key={u.key} value={u.key}>{t[`unit_${u.key}`] ?? u.key}</option>
              ))}
            </select>
          </label>
        </div>
        <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: 'none' }}>
          {LAND_UNITS.map((u) => (
            <li key={u.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.3rem 0', borderTop: '1px solid var(--border)' }}>
              <span>{t[`unit_${u.key}`] ?? u.key}</span>
              <strong dir="ltr">{fmt(m2 / u.m2, 3)}</strong>
            </li>
          ))}
        </ul>
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0.5rem 0 0' }}>{t.unitsNote}</p>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: '0 0 0.25rem' }}>{t.landArea}</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>{t.shoeHint}</p>
        <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '0.75rem' }}>
          {points.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <span style={{ minWidth: '2.5rem', fontWeight: 700 }}>#{i + 1}</span>
              <label style={{ flex: 1 }}>
                {t.shoeX}
                <input type="number" style={inputStyle} value={p.x} step={0.1} onChange={(e) => setPoint(i, 'x', Number(e.target.value))} />
              </label>
              <label style={{ flex: 1 }}>
                {t.shoeY}
                <input type="number" style={inputStyle} value={p.y} step={0.1} onChange={(e) => setPoint(i, 'y', Number(e.target.value))} />
              </label>
              {points.length > 3 && (
                <button type="button" onClick={() => setPoints((prev) => prev.filter((_, j) => j !== i))}>
                  {t.shoeRemove}
                </button>
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setPoints((prev) => [...prev, { x: 0, y: 0 }])}>
          {t.shoeAdd}
        </button>
        <div style={{ marginTop: '0.75rem', background: 'var(--navy)', color: '#fff', borderRadius: 8, padding: '0.75rem 1rem' }}>
          <strong style={{ color: 'var(--gold-light)' }}>{t.shoeArea}: </strong>
          <span dir="ltr" style={{ fontWeight: 800 }}>
            {fmt(area, 2)} m² · {fmt(area / 4200, 3)} {t.unit_feddan} · {fmt(area / 175, 2)} {t.unit_qirat}
          </span>
          <p style={{ margin: '0.25rem 0 0', color: '#c9d4e3', fontSize: '0.85rem' }}>{t.shoeExample}</p>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0.5rem 0 0' }}>
          {t.formula} {t.shoelaceFormula}
        </p>
      </div>

      <HabitCard lang={lang} onWriteReport={props.onWriteReport} />
    </div>
  )
}

export const MODULE = {
  id: 'units',
  navSection: 'tools' as const,
  order: 13,
  titleKey: 'navUnits',
  component: UnitsModule,
}
