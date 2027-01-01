// CVEDR calculators — shared types + pure math helpers.
// Self-contained: no imports from src/data/* or src/auth/*.

export type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

export interface WorkRow {
  activity: string
  qty: number
  unit: string
  notes: string
}

export interface ModuleProps {
  lang?: string
  guest?: boolean
  onAttachToReport?: (row: WorkRow) => void
  project?: { name?: string; currency?: string; country?: string } | null
}

export type Vals = Record<string, number | string>

export interface ResultLine {
  labelKey: string
  value: number
  unit: string
  decimals?: number
  /** Text result (e.g. SPT classification) instead of a number. */
  textKey?: string
}

export interface UnitOption {
  value: string
  factor: number // multiply the entered value to get the base unit
}

export interface SelectOption {
  value: string
  labelKey: string
}

export interface FieldDef {
  key: string
  labelKey: string
  type: 'number' | 'select'
  def: number | string
  min?: number
  step?: number
  unit?: string
  unitOptions?: UnitOption[]
  options?: SelectOption[]
}

export interface CalcDef {
  id: string
  cat:
    | 'concrete'
    | 'rebar'
    | 'masonry'
    | 'finishing'
    | 'soil'
    | 'water'
    | 'mep'
    | 'land'
    | 'money'
    | 'project'
  /** false = formula not yet reviewed: show an honest "pending review" state, no numbers. */
  reviewed: boolean
  codeRefs: string[]
  /** Index of the primary result line (used for attach-to-report qty). */
  primaryIndex?: number
  /** Unit of the primary result, for the market-price cost line. */
  priceLabelKey?: string
  /** Cost basis: 'primary' (default) or a named input field (e.g. floor area). */
  costFrom?: 'primary' | 'field'
  costField?: string
  fields: FieldDef[]
  compute: (v: Vals) => ResultLine[]
  /** Custom renderer id ('rollup' | 'shoelace') — handled by index.tsx. */
  custom?: 'rollup' | 'shoelace'
}

export const num = (v: Vals, key: string, fallback = 0): number => {
  const x = v[key]
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback
}

export const str = (v: Vals, key: string, fallback = ''): string => {
  const x = v[key]
  return typeof x === 'string' ? x : fallback
}

/** Rebar weight kg/m (ES 262 / Fort Steel Egypt table; d²/162 fallback). */
export const REBAR_KG_PER_M: Record<string, number> = {
  '6': 0.222,
  '8': 0.395,
  '10': 0.617,
  '12': 0.888,
  '14': 1.21,
  '16': 1.58,
  '18': 2.0,
  '20': 2.47,
  '22': 2.98,
  '25': 3.85,
  '28': 4.83,
  '32': 6.31,
}

export function rebarKgPerM(diaMm: number): number {
  const t = REBAR_KG_PER_M[String(diaMm)]
  if (t) return t
  return (diaMm * diaMm) / 162
}

/** Cement kg per m³ of concrete by class (site mix guide, ECP 203 / EN 206). */
export const CEMENT_KG_PER_M3: Record<string, number> = {
  'C20/25': 300,
  'C25/30': 350,
  'C30/37': 380,
  'C35/45': 420,
}

/** SPT N classification (Terzaghi & Peck tables; correlations, not measurements). */
export function sptDescription(n: number, soil: 'sand' | 'clay'): string {
  if (soil === 'sand') {
    if (n <= 4) return 'spt_sand_veryLoose'
    if (n <= 10) return 'spt_sand_loose'
    if (n <= 30) return 'spt_sand_medium'
    if (n <= 50) return 'spt_sand_dense'
    return 'spt_sand_veryDense'
  }
  if (n <= 2) return 'spt_clay_verySoft'
  if (n <= 4) return 'spt_clay_soft'
  if (n <= 8) return 'spt_clay_medium'
  if (n <= 15) return 'spt_clay_stiff'
  if (n <= 30) return 'spt_clay_veryStiff'
  return 'spt_clay_hard'
}

export function fmt(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '—'
  const r = Math.abs(n) < 1000 ? n : Math.round(n * 100) / 100
  return r.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })
}

/** Shoelace formula: polygon area from X/Y points. */
export function shoelaceArea(points: { x: number; y: number }[]): number {
  if (points.length < 3) return 0
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

/** Regional land units: value in m². */
export const LAND_UNITS: { key: string; m2: number }[] = [
  { key: 'm2', m2: 1 },
  { key: 'hectare', m2: 10000 },
  { key: 'feddan', m2: 4200 },
  { key: 'qirat', m2: 175 },
  { key: 'sahm', m2: 175 / 24 },
  { key: 'donum', m2: 1000 },
]
