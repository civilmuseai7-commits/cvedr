// Project create/edit form: country-adaptive defaults (code/currency/tax),
// land area with regional units, code picker with the Egypt warning and the
// "code stated by user — not verified by CVEDR" label, and the record-only
// soil section (never computes bearing capacity).
import { useState } from 'react'
import type { Dict } from '../i18n/index.ts'
import type {
  CountryCode, DesignCodeId, LandUnit, Project, ProjectType, SoilProblemFlag,
} from '../data/types.ts'
import { DESIGN_CODES, emptySoilReference, nowISO, uid } from '../data/types.ts'
import { COUNTRIES, countryDefaults, isEgyptNonEcpWarning, landAreaToM2 } from '../data/countries.ts'
import { store } from '../data/store.ts'

const LAND_UNITS: LandUnit[] = ['feddan', 'qirat', 'm2', 'hectare', 'donum', 'sahm']
const PROJECT_TYPES: ProjectType[] = ['residential', 'commercial', 'industrial', 'infrastructure', 'other']
const SOIL_FLAGS: SoilProblemFlag[] = ['expansive', 'collapsible', 'sabkha', 'organic', 'fill', 'sulfate', 'liquefaction']

const inputStyle: React.CSSProperties = { display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '0.75rem' }

interface Props {
  t: Dict
  accountId: string
  existing?: Project | null
  onSaved: (p: Project) => void
  onCancel: () => void
}

export default function ProjectForm({ t, accountId, existing, onSaved, onCancel }: Props) {
  const [name, setName] = useState(existing?.name ?? '')
  const [location, setLocation] = useState(existing?.location ?? '')
  const [country, setCountry] = useState<CountryCode>(existing?.country ?? 'EG')
  const [type, setType] = useState<ProjectType>(existing?.type ?? 'residential')
  const [landArea, setLandArea] = useState(existing?.landArea != null ? String(existing.landArea) : '')
  const [landUnit, setLandUnit] = useState<LandUnit>(existing?.landUnit ?? countryDefaults(country).defaultLandUnit)
  const [code, setCode] = useState<DesignCodeId>(existing?.code ?? countryDefaults(country).defaultCode)
  const [codeEdition, setCodeEdition] = useState(existing?.codeEdition ?? '')
  const [codeOtherText, setCodeOtherText] = useState(existing?.codeOtherText ?? '')
  const [soil, setSoil] = useState(existing?.soil ?? emptySoilReference())
  const [error, setError] = useState('')
  const [showSoil, setShowSoil] = useState(Boolean(existing?.soil.reportRef))

  const defaults = countryDefaults(country)
  const showWarning = isEgyptNonEcpWarning(country, code)
  const m2 = landAreaToM2(landArea === '' ? null : Number(landArea), landUnit)

  function onCountryChange(c: CountryCode) {
    setCountry(c)
    const d = countryDefaults(c)
    // Switching country updates the defaults (code + land unit), as the spec requires.
    if (!existing) {
      setCode(d.defaultCode)
      setLandUnit(d.defaultLandUnit)
    }
  }

  function toggleFlag(flag: SoilProblemFlag) {
    setSoil((s) => ({
      ...s,
      problemFlags: s.problemFlags.includes(flag)
        ? s.problemFlags.filter((f) => f !== flag)
        : [...s.problemFlags, flag],
    }))
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError(t.required + ': ' + t.projName); return }
    const area = landArea === '' ? null : Number(landArea)
    if (landArea !== '' && (!Number.isFinite(area) || (area as number) <= 0)) {
      setError(t.projLandArea); return
    }
    const p: Project = {
      id: existing?.id ?? uid(),
      accountId,
      name: name.trim(),
      location: location.trim(),
      country,
      type,
      landArea: area,
      landUnit,
      code,
      codeEdition: codeEdition.trim() || DESIGN_CODES.find((c) => c.id === code)?.edition || '',
      codeOtherText: codeOtherText.trim(),
      soil,
      createdAt: existing?.createdAt ?? nowISO(),
      updatedAt: nowISO(),
    }
    const saved = await store.saveProject(p)
    onSaved(saved)
  }

  const flagKey: Record<SoilProblemFlag, string> = {
    expansive: 'soilFlagExpansive', collapsible: 'soilFlagCollapsible', sabkha: 'soilFlagSabkha',
    organic: 'soilFlagOrganic', fill: 'soilFlagFill', sulfate: 'soilFlagSulfate', liquefaction: 'soilFlagLiquefaction',
  }

  return (
    <form onSubmit={(e) => void save(e)} className="card">
      <h2 style={{ marginTop: 0 }}>{existing ? t.projEdit : t.projNew}</h2>
      <label style={labelStyle}>
        {t.projName} *
        <input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} required />
      </label>
      <label style={labelStyle}>
        {t.projLocation}
        <input value={location} onChange={(e) => setLocation(e.target.value)} style={inputStyle} />
      </label>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
          {t.projCountry}
          <select value={country} onChange={(e) => onCountryChange(e.target.value as CountryCode)} style={inputStyle}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.nameAr} / {c.nameEn}</option>
            ))}
          </select>
        </label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
          {t.projType}
          <select value={type} onChange={(e) => setType(e.target.value as ProjectType)} style={inputStyle}>
            {PROJECT_TYPES.map((pt) => (
              <option key={pt} value={pt}>{t['projType' + pt[0].toUpperCase() + pt.slice(1)]}</option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
          {t.projLandArea}
          <input
            type="number" min="0" step="any" value={landArea}
            onChange={(e) => setLandArea(e.target.value)} style={inputStyle}
          />
        </label>
        <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
          {t.projLandUnit}
          <select value={landUnit} onChange={(e) => setLandUnit(e.target.value as LandUnit)} style={inputStyle}>
            {LAND_UNITS.map((u) => (
              <option key={u} value={u}>{t['projLandUnit' + u[0].toUpperCase() + u.slice(1)]}</option>
            ))}
          </select>
        </label>
        {m2 != null && (
          <p style={{ color: 'var(--muted)', margin: '0 0 0.75rem' }}>≈ {m2.toLocaleString()} m²</p>
        )}
      </div>

      <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
        <legend style={{ fontWeight: 700 }}>{t.projCode}</legend>
        <label style={labelStyle}>
          <select value={code} onChange={(e) => setCode(e.target.value as DesignCodeId)} style={inputStyle}>
            {DESIGN_CODES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}{c.withdrawn ? ` — ${t.projCodeWithdrawn}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label style={labelStyle}>
          {t.projCodeEdition}
          <input value={codeEdition} onChange={(e) => setCodeEdition(e.target.value)} style={inputStyle} placeholder={DESIGN_CODES.find((c) => c.id === code)?.edition ?? ''} />
        </label>
        {code === 'OTHER' && (
          <label style={labelStyle}>
            {t.projCodeOther}
            <input value={codeOtherText} onChange={(e) => setCodeOtherText(e.target.value)} style={inputStyle} />
          </label>
        )}
        <p style={{ color: 'var(--muted)', margin: '0.25rem 0' }}>{t.projCodeLabel} · {defaults.currency} · {defaults.taxLabel}</p>
        {showWarning && (
          <p style={{ color: 'var(--danger)', fontWeight: 700, margin: '0.5rem 0 0' }} role="alert">
            {t.projCodeWarning}
          </p>
        )}
      </fieldset>

      <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
        <legend style={{ fontWeight: 700 }}>{t.projSoilReport}</legend>
        {!soil.reportRef && !showSoil && (
          <p style={{ color: 'var(--danger)', margin: '0 0 0.5rem' }}>{t.soilNoReport}</p>
        )}
        <button type="button" onClick={() => setShowSoil(!showSoil)}>
          {showSoil ? t.close : t.soilTitle}
        </button>
        {showSoil && (
          <div style={{ marginTop: '0.75rem' }}>
            <label style={labelStyle}>
              {t.soilReportRef}
              <input value={soil.reportRef} onChange={(e) => setSoil({ ...soil, reportRef: e.target.value })} style={inputStyle} />
            </label>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
                {t.soilAuthor}
                <input value={soil.author} onChange={(e) => setSoil({ ...soil, author: e.target.value })} style={inputStyle} />
              </label>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
                {t.soilReportDate}
                <input type="date" value={soil.reportDate} onChange={(e) => setSoil({ ...soil, reportDate: e.target.value })} style={inputStyle} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
                {t.soilWaterTable}
                <input
                  type="number" step="0.1" min="0" value={soil.waterTableM ?? ''}
                  onChange={(e) => setSoil({ ...soil, waterTableM: e.target.value === '' ? null : Number(e.target.value) })}
                  style={inputStyle}
                />
              </label>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
                {t.soilWaterTableDate}
                <input type="date" value={soil.waterTableDate} onChange={(e) => setSoil({ ...soil, waterTableDate: e.target.value })} style={inputStyle} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
                {t.soilFoundationType}
                <input value={soil.foundationType} onChange={(e) => setSoil({ ...soil, foundationType: e.target.value })} style={inputStyle} />
              </label>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
                {t.soilFoundationDepth}
                <input
                  type="number" step="0.1" min="0" value={soil.foundationDepthM ?? ''}
                  onChange={(e) => setSoil({ ...soil, foundationDepthM: e.target.value === '' ? null : Number(e.target.value) })}
                  style={inputStyle}
                />
              </label>
            </div>
            <label style={labelStyle}>
              {t.soilBearing}
              <input
                type="number" step="1" min="0" value={soil.bearingCapacityKpa ?? ''}
                onChange={(e) => setSoil({ ...soil, bearingCapacityKpa: e.target.value === '' ? null : Number(e.target.value) })}
                style={inputStyle}
              />
            </label>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label style={{ ...labelStyle, flex: 1, minWidth: 160 }}>
                {t.soilBearingAuthor}
                <input value={soil.bearingCapacityAuthor} onChange={(e) => setSoil({ ...soil, bearingCapacityAuthor: e.target.value })} style={inputStyle} />
              </label>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
                {t.soilBearingDate}
                <input type="date" value={soil.bearingCapacityDate} onChange={(e) => setSoil({ ...soil, bearingCapacityDate: e.target.value })} style={inputStyle} />
              </label>
            </div>
            <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.75rem' }}>
              <legend>{t.soilFlags}</legend>
              <div style={{ display: 'flex', gap: '0.5rem 1rem', flexWrap: 'wrap' }}>
                {SOIL_FLAGS.map((f) => (
                  <label key={f} style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <input type="checkbox" checked={soil.problemFlags.includes(f)} onChange={() => toggleFlag(f)} />
                    {t[flagKey[f]]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label style={{ ...labelStyle, marginTop: '0.75rem' }}>
              {t.soilNotes}
              <textarea value={soil.notes} onChange={(e) => setSoil({ ...soil, notes: e.target.value })} style={{ ...inputStyle, minHeight: 60 }} />
            </label>
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              {t.soilTitle}
            </p>
          </div>
        )}
      </fieldset>

      {error && <p style={{ color: 'var(--danger)', fontWeight: 700 }} role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button type="submit" className="primary">{t.save}</button>
        <button type="button" onClick={onCancel}>{t.cancel}</button>
      </div>
    </form>
  )
}
