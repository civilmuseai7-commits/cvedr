// CVEDR data model — local-first. All record-only: the app never computes
// bearing capacity, never certifies code compliance, never invents entries.

export type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

export type CountryCode =
  | 'EG' | 'SA' | 'AE' | 'QA' | 'KW' | 'BH' | 'OM' | 'JO' | 'MA'
  | 'IN' | 'GB' | 'US' | 'FR' | 'ES' | 'OTHER'

export type LandUnit = 'feddan' | 'qirat' | 'm2' | 'hectare' | 'donum' | 'sahm'

export type DesignCodeId =
  | 'ECP203' | 'ECP202' | 'ECP201' | 'ECP205' | 'ECP204'
  | 'SBC304' | 'SBC301' | 'ACI318' | 'EC2' | 'EC7' | 'BS8110' | 'QCS2014' | 'OTHER'

export interface DesignCode {
  id: DesignCodeId
  label: string
  edition: string
  withdrawn?: boolean
}

export const DESIGN_CODES: DesignCode[] = [
  { id: 'ECP203', label: 'ECP 203 — Reinforced concrete', edition: '2020' },
  { id: 'ECP202', label: 'ECP 202 — Soil & foundations', edition: '2001' },
  { id: 'ECP201', label: 'ECP 201 — Loads (incl. seismic Ch. 8)', edition: '2012' },
  { id: 'ECP205', label: 'ECP 205 — Steel structures', edition: '2007 (LRFD)' },
  { id: 'ECP204', label: 'ECP 204 — Masonry', edition: '2005' },
  { id: 'SBC304', label: 'SBC 304 — Concrete (Saudi)', edition: '2024' },
  { id: 'SBC301', label: 'SBC 301 — Loads (Saudi)', edition: '2024' },
  { id: 'ACI318', label: 'ACI 318 — Structural concrete', edition: '318-19' },
  { id: 'EC2', label: 'Eurocode 2 — EN 1992-1-1', edition: '2004' },
  { id: 'EC7', label: 'Eurocode 7 — EN 1997 (geotechnical)', edition: '2004' },
  { id: 'BS8110', label: 'BS 8110 — Structural concrete', edition: '1997', withdrawn: true },
  { id: 'QCS2014', label: 'QCS 2014 — Qatar Construction Specs', edition: '2014' },
  { id: 'OTHER', label: 'Other / project specification', edition: '' },
]

export type ProjectType =
  | 'residential' | 'commercial' | 'industrial' | 'infrastructure' | 'other'

export type SoilProblemFlag =
  | 'expansive' | 'collapsible' | 'sabkha' | 'organic' | 'fill'
  | 'sulfate' | 'liquefaction'

export interface SptReading {
  depthM: number
  n: number
}

export interface SoilLayer {
  id: string
  topM: number
  bottomM: number
  description: string
  uscs: string
}

export interface SoilReference {
  reportRef: string
  author: string
  reportDate: string
  boreholes: { id: string; depthM: number }[]
  layers: SoilLayer[]
  spt: SptReading[]
  waterTableM: number | null
  waterTableDate: string
  foundationType: string
  foundationDepthM: number | null
  /** Allowable bearing capacity AS STATED in the geotech report — never computed. */
  bearingCapacityKpa: number | null
  bearingCapacityAuthor: string
  bearingCapacityDate: string
  problemFlags: SoilProblemFlag[]
  notes: string
}

export function emptySoilReference(): SoilReference {
  return {
    reportRef: '', author: '', reportDate: '',
    boreholes: [], layers: [], spt: [],
    waterTableM: null, waterTableDate: '',
    foundationType: '', foundationDepthM: null,
    bearingCapacityKpa: null, bearingCapacityAuthor: '', bearingCapacityDate: '',
    problemFlags: [], notes: '',
  }
}

export interface Project {
  id: string
  accountId: string
  name: string
  location: string
  country: CountryCode
  type: ProjectType
  landArea: number | null
  landUnit: LandUnit
  code: DesignCodeId
  codeEdition: string
  codeOtherText: string
  soil: SoilReference
  createdAt: string
  updatedAt: string
}

export type Trade =
  | 'engineer' | 'mason' | 'steelFixer' | 'carpenter' | 'helper'
  | 'concreteGang' | 'welder' | 'electrician' | 'plumber' | 'painter'
  | 'scaffolder' | 'operator' | 'storekeeper' | 'safetyOfficer' | 'other'

export interface LabourRow {
  id: string
  trade: Trade
  tradeOther: string
  count: number
  hours: number
  overtimeHours: number
  subcontractor: string
}

export interface EquipmentRow {
  id: string
  name: string
  owned: boolean
  workingHours: number
  idleHours: number
  idleReason: string
}

export interface MaterialRow {
  id: string
  name: string
  quantity: number
  unit: string
  supplier: string
  deliveryNote: string
  status: 'accepted' | 'rejected'
  rejectReason: string
  consumed: boolean
}

export interface WorkRow {
  id: string
  specialty: string
  activity: string
  location: string
  quantity: number
  unit: string
  cumulative: number
  percent: number
  planned: number
}

export interface DelayRow {
  id: string
  startTime: string
  endTime: string
  cause: string
  informedWho: string
  informedWhen: string
}

export interface InspectionRow {
  id: string
  description: string
  result: 'pass' | 'fail' | 'pending'
  slumpMm: number | null
  cubesCast: number
  cubeIds: string
}

export interface PhotoMeta {
  id: string
  name: string
  dataUrl: string
  takenAt: string
  activityRef: string
  /** GPS is stored only when the device provides it; never invented. */
  lat: number | null
  lng: number | null
}

export type Specialty = 'civil' | 'electrical' | 'mechanical' | 'plumbing' | 'other'

export type ReportStatus = 'draft' | 'submitted' | 'approved' | 'rejected'

export interface Report {
  id: string
  accountId: string
  projectId: string
  number: number
  date: string
  shiftStart: string
  shiftEnd: string
  author: string
  client: string
  consultant: string
  contractor: string
  weatherAm: string
  weatherPm: string
  temperatureC: number | null
  rainfallMm: number | null
  wind: string
  weatherHoursLost: number
  labour: LabourRow[]
  equipment: EquipmentRow[]
  materials: MaterialRow[]
  work: WorkRow[]
  specialties: Specialty[]
  delays: DelayRow[]
  instructions: string
  rfis: string
  visitors: string
  inspections: InspectionRow[]
  safetyToolbox: string
  safetyIncidents: string
  soilAsFound: string
  soilWaterM: number | null
  foundingAcceptedBy: string
  foundingAcceptedAt: string
  photos: PhotoMeta[]
  tomorrowPlan: string
  signatures: { name: string; role: string; at: string }[]
  status: ReportStatus
  rejectionReason: string
  aiDraft: boolean
  createdAt: string
  updatedAt: string
  /** Versioned corrections are addenda, never silent overwrites. */
  addenda: { at: string; by: string; text: string }[]
}

export interface StockItem {
  id: string
  accountId: string
  projectId: string
  name: string
  unit: string
  balance: number
  lowAt: number
  updatedAt: string
}

export interface BoqItem {
  id: string
  accountId: string
  projectId: string
  code: string
  description: string
  unit: string
  qtyPlanned: number
  qtyDone: number
  rate: number
  updatedAt: string
}

export interface Certificate {
  id: string
  accountId: string
  projectId: string
  number: number
  date: string
  boqItemIds: string[]
  amount: number
  vatRate: number
  vatAmount: number
  total: number
  status: 'draft' | 'issued' | 'paid'
  createdAt: string
}

export interface QuoteItem {
  id: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
}

export interface Quote {
  id: string
  accountId: string
  projectId: string | null
  title: string
  client: string
  date: string
  items: QuoteItem[]
  profitPct: number
  vatRate: number
  subtotal: number
  profitAmount: number
  vatAmount: number
  total: number
  status: 'draft' | 'sent' | 'accepted'
  createdAt: string
}

export interface Account {
  id: string
  email: string
  /** SHA-256 hex of the password. Never store a plaintext password. */
  passwordHash: string
  isAdmin: boolean
  createdAt: string
  /** SHA-256 hex of the recovery code; null when no code is set. */
  recoveryHash: string | null
  recoveryCreatedAt: string | null
}

export type CollectionName =
  | 'projects' | 'reports' | 'stock' | 'boq' | 'certificates' | 'quotes'

export type AnyRecord =
  | Project | Report | StockItem | BoqItem | Certificate | Quote

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function nowISO(): string {
  return new Date().toISOString()
}
