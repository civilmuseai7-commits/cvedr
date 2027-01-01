// Daily report form — the 12 practitioner sections (research §3.1):
// header, weather, labour by trade, equipment, materials (delivery-note no.),
// work completed (qty/unit/location/cumulative/%), planned vs actual, delays
// (start/end + cause + who informed), instructions/RFIs/visitors, inspections
// & tests (slump + cubes), safety, photos (timestamp stamp), tomorrow plan,
// signatures labelled "electronic acknowledgement — not a qualified
// e-signature under Law 15/2004". Multi-specialty, approval workflow
// draft → submitted → approved/rejected, approved reports locked, validation
// with red scroll-to-error, autosave, "Duplicate yesterday".
import { useEffect, useRef, useState } from 'react'
import type { Dict } from '../i18n/index.ts'
import type {
  DelayRow, EquipmentRow, InspectionRow, LabourRow, MaterialRow,
  PhotoMeta, Project, Report, Specialty, Trade, WorkRow,
} from '../data/types.ts'
import { nowISO, todayISO, uid } from '../data/types.ts'
import { store } from '../data/store.ts'

const TRADES: Trade[] = ['engineer', 'mason', 'steelFixer', 'carpenter', 'helper', 'concreteGang', 'welder', 'electrician', 'plumber', 'painter', 'scaffolder', 'operator', 'storekeeper', 'safetyOfficer', 'other']
const SPECIALTIES: Specialty[] = ['civil', 'electrical', 'mechanical', 'plumbing', 'other']

const inputStyle: React.CSSProperties = { display: 'block', width: '100%', padding: '0.5rem', marginTop: '0.25rem' }
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '0.5rem' }
const rowGrid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem', alignItems: 'end', border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem', marginBottom: '0.5rem' }

export function emptyReport(projectId: string, accountId: string, number: number, author: string): Report {
  return {
    id: uid(), accountId, projectId, number, date: todayISO(),
    shiftStart: '08:00', shiftEnd: '17:00', author, client: '', consultant: '', contractor: '',
    weatherAm: '', weatherPm: '', temperatureC: null, rainfallMm: null, wind: '', weatherHoursLost: 0,
    labour: [], equipment: [], materials: [], work: [], specialties: ['civil'],
    delays: [], instructions: '', rfis: '', visitors: '',
    inspections: [], safetyToolbox: '', safetyIncidents: '',
    soilAsFound: '', soilWaterM: null, foundingAcceptedBy: '', foundingAcceptedAt: '',
    photos: [], tomorrowPlan: '', signatures: [],
    status: 'draft', rejectionReason: '', aiDraft: false,
    createdAt: nowISO(), updatedAt: nowISO(), addenda: [],
  }
}

interface Props {
  t: Dict
  accountId: string
  projects: Project[]
  existing: Report | null
  initialProjectId?: string
  onSaved: (r: Report) => void
  onCancel: () => void
  onView: (r: Report) => void
}

export default function ReportForm({ t, accountId, projects, existing, initialProjectId, onSaved, onCancel, onView }: Props) {
  const [r, setR] = useState<Report>(() => {
    if (existing) return existing
    const pid = initialProjectId ?? projects[0]?.id ?? ''
    return emptyReport(pid, accountId, pid ? store.nextReportNumber(pid) : 1, '')
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [savedNote, setSavedNote] = useState('')
  const [addendumText, setAddendumText] = useState('')
  const [sigName, setSigName] = useState('')
  const [sigRole, setSigRole] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [dupNote, setDupNote] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const locked = store.isLocked(r)
  const project = projects.find((p) => p.id === r.projectId) ?? null

  const update = <K extends keyof Report>(key: K, value: Report[K]) => {
    setR((prev) => ({ ...prev, [key]: value }))
  }

  // Autosave (debounced) — drafts only; approved reports are locked.
  useEffect(() => {
    if (locked || !r.projectId) return
    const timer = setTimeout(() => {
      store.autosave('reports', r, 0)
      setSavedNote(t.repAutosaved)
    }, 800)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r])

  function validate(): boolean {
    const errs: Record<string, string> = {}
    if (!r.projectId) errs.projectId = t.required
    if (!r.date) errs.date = t.required
    if (!r.author.trim()) errs.author = t.required
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0]
      const el = document.getElementById(`field-${first}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus()
      return false
    }
    return true
  }

  async function save(status?: Report['status']) {
    if (!validate()) return null
    const saved = await store.saveReport({ ...r, status: status ?? r.status, updatedAt: nowISO() })
    setR(saved)
    setSavedNote(t.repSaved)
    return saved
  }

  function errStyle(key: string): React.CSSProperties {
    return errors[key] ? { borderColor: 'var(--danger)', borderWidth: 2 } : {}
  }

  function duplicateYesterday() {
    if (!r.projectId) return
    const copy = store.duplicateYesterday(r.projectId, r.date)
    if (!copy) { setDupNote(t.repNoYesterday); return }
    copy.author = r.author
    setR(copy)
    setDupNote('')
  }

  async function onPhotoFiles(files: FileList | null) {
    if (!files) return
    for (const file of Array.from(files)) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.readAsDataURL(file)
      })
      let lat: number | null = null
      let lng: number | null = null
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 })
        })
        lat = pos.coords.latitude
        lng = pos.coords.longitude
      } catch {
        // GPS unavailable — photo keeps its timestamp stamp only.
      }
      const meta: PhotoMeta = {
        id: uid(), name: file.name, dataUrl, takenAt: nowISO(), activityRef: '', lat, lng,
      }
      setR((prev) => ({ ...prev, photos: [...prev.photos, meta] }))
    }
  }

  const manHours = r.labour.reduce((s, l) => s + l.count * (l.hours + l.overtimeHours), 0)

  const section = (title: string, children: React.ReactNode) => (
    <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
      <legend style={{ fontWeight: 700 }}>{title}</legend>
      {children}
    </fieldset>
  )

  return (
    <form ref={formRef} className="card" onSubmit={(e) => { e.preventDefault(); void save().then((s) => s && onSaved(s)) }}>
      <h2 style={{ marginTop: 0 }}>
        {existing ? `${t.repView} #${r.number}` : t.repNew}
        {' — '}
        <span style={{ fontSize: '0.9rem' }}>{t[r.status === 'draft' ? 'repDraft' : r.status === 'submitted' ? 'repSubmitted' : r.status === 'approved' ? 'repApproved' : 'repRejected']}</span>
      </h2>
      {locked && <p style={{ color: 'var(--danger)', fontWeight: 700 }}>{t.repLocked}</p>}
      {r.status === 'rejected' && r.rejectionReason && (
        <p style={{ color: 'var(--danger)' }}><strong>{t.repRejectionReason}:</strong> {r.rejectionReason}</p>
      )}

      {section(t.repTitle, (
        <>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ ...labelStyle, flex: 1, minWidth: 180 }}>
              {t.repProject} *
              <select id="field-projectId" value={r.projectId} disabled={locked}
                onChange={(e) => { const pid = e.target.value; update('projectId', pid); update('number', store.nextReportNumber(pid)) }}
                style={{ ...inputStyle, ...errStyle('projectId') }}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>
              {t.repDate} *
              <input id="field-date" type="date" value={r.date} disabled={locked}
                onChange={(e) => update('date', e.target.value)} style={{ ...inputStyle, ...errStyle('date') }} />
            </label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>
              {t.repNumber}
              <input value={r.number} readOnly style={inputStyle} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>
              {t.repShiftStart}
              <input type="time" value={r.shiftStart} disabled={locked} onChange={(e) => update('shiftStart', e.target.value)} style={inputStyle} />
            </label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>
              {t.repShiftEnd}
              <input type="time" value={r.shiftEnd} disabled={locked} onChange={(e) => update('shiftEnd', e.target.value)} style={inputStyle} />
            </label>
            <label style={{ ...labelStyle, flex: 2, minWidth: 180 }}>
              {t.repAuthor} *
              <input id="field-author" value={r.author} disabled={locked} onChange={(e) => update('author', e.target.value)} style={{ ...inputStyle, ...errStyle('author') }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repClient}<input value={r.client} disabled={locked} onChange={(e) => update('client', e.target.value)} style={inputStyle} /></label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repConsultant}<input value={r.consultant} disabled={locked} onChange={(e) => update('consultant', e.target.value)} style={inputStyle} /></label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repContractor}<input value={r.contractor} disabled={locked} onChange={(e) => update('contractor', e.target.value)} style={inputStyle} /></label>
          </div>
          <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.75rem' }}>
            <legend>{t.repSpecialty}</legend>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {SPECIALTIES.map((s) => (
                <label key={s} style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                  <input type="checkbox" disabled={locked} checked={r.specialties.includes(s)}
                    onChange={() => update('specialties', r.specialties.includes(s) ? r.specialties.filter((x) => x !== s) : [...r.specialties, s])} />
                  {t['repSpec' + s[0].toUpperCase() + s.slice(1)]}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      ))}

      {section(t.repWeather, (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repWeatherAm}<input value={r.weatherAm} disabled={locked} onChange={(e) => update('weatherAm', e.target.value)} style={inputStyle} /></label>
          <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repWeatherPm}<input value={r.weatherPm} disabled={locked} onChange={(e) => update('weatherPm', e.target.value)} style={inputStyle} /></label>
          <label style={{ ...labelStyle, flex: 1, minWidth: 110 }}>{t.repTemp}<input type="number" value={r.temperatureC ?? ''} disabled={locked} onChange={(e) => update('temperatureC', e.target.value === '' ? null : Number(e.target.value))} style={inputStyle} /></label>
          <label style={{ ...labelStyle, flex: 1, minWidth: 110 }}>{t.repRain}<input type="number" value={r.rainfallMm ?? ''} disabled={locked} onChange={(e) => update('rainfallMm', e.target.value === '' ? null : Number(e.target.value))} style={inputStyle} /></label>
          <label style={{ ...labelStyle, flex: 1, minWidth: 110 }}>{t.repWind}<input value={r.wind} disabled={locked} onChange={(e) => update('wind', e.target.value)} style={inputStyle} /></label>
          <label style={{ ...labelStyle, flex: 1, minWidth: 110 }}>{t.repHoursLost}<input type="number" min="0" value={r.weatherHoursLost} disabled={locked} onChange={(e) => update('weatherHoursLost', Number(e.target.value))} style={inputStyle} /></label>
        </div>
      ))}

      {section(`${t.repLabour} — ${manHours} ${t.repManHours}`, (
        <>
          <button type="button" disabled={locked} onClick={duplicateYesterday}>{t.repDuplicateYesterday}</button>
          {dupNote && <p style={{ color: 'var(--muted)' }}>{dupNote}</p>}
          {r.labour.map((l, i) => (
            <div key={l.id} style={rowGrid}>
              <label style={labelStyle}>{t.repTrade}
                <select value={l.trade} disabled={locked} onChange={(e) => update('labour', r.labour.map((x, j) => j === i ? { ...x, trade: e.target.value as Trade } : x))} style={inputStyle}>
                  {TRADES.map((tr) => <option key={tr} value={tr}>{t['trade' + tr[0].toUpperCase() + tr.slice(1)]}</option>)}
                </select>
              </label>
              <label style={labelStyle}>{t.count}<input type="number" min="0" value={l.count} disabled={locked} onChange={(e) => update('labour', r.labour.map((x, j) => j === i ? { ...x, count: Number(e.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.hours}<input type="number" min="0" step="0.5" value={l.hours} disabled={locked} onChange={(e) => update('labour', r.labour.map((x, j) => j === i ? { ...x, hours: Number(e.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repOvertime}<input type="number" min="0" step="0.5" value={l.overtimeHours} disabled={locked} onChange={(e) => update('labour', r.labour.map((x, j) => j === i ? { ...x, overtimeHours: Number(e.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repSubcontractor}<input value={l.subcontractor} disabled={locked} onChange={(e) => update('labour', r.labour.map((x, j) => j === i ? { ...x, subcontractor: e.target.value } : x))} style={inputStyle} /></label>
              <button type="button" disabled={locked} onClick={() => update('labour', r.labour.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('labour', [...r.labour, { id: uid(), trade: 'helper', tradeOther: '', count: 1, hours: 8, overtimeHours: 0, subcontractor: '' } as LabourRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repEquipment, (
        <>
          {r.equipment.map((e, i) => (
            <div key={e.id} style={rowGrid}>
              <label style={labelStyle}>{t.repEquipName}<input value={e.name} disabled={locked} onChange={(ev) => update('equipment', r.equipment.map((x, j) => j === i ? { ...x, name: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repOwned}/{t.repHired}
                <select value={e.owned ? 'owned' : 'hired'} disabled={locked} onChange={(ev) => update('equipment', r.equipment.map((x, j) => j === i ? { ...x, owned: ev.target.value === 'owned' } : x))} style={inputStyle}>
                  <option value="owned">{t.repOwned}</option>
                  <option value="hired">{t.repHired}</option>
                </select>
              </label>
              <label style={labelStyle}>{t.repWorkingHours}<input type="number" min="0" step="0.5" value={e.workingHours} disabled={locked} onChange={(ev) => update('equipment', r.equipment.map((x, j) => j === i ? { ...x, workingHours: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repIdleHours}<input type="number" min="0" step="0.5" value={e.idleHours} disabled={locked} onChange={(ev) => update('equipment', r.equipment.map((x, j) => j === i ? { ...x, idleHours: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repIdleReason}<input value={e.idleReason} disabled={locked} onChange={(ev) => update('equipment', r.equipment.map((x, j) => j === i ? { ...x, idleReason: ev.target.value } : x))} style={inputStyle} /></label>
              <button type="button" disabled={locked} onClick={() => update('equipment', r.equipment.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('equipment', [...r.equipment, { id: uid(), name: '', owned: true, workingHours: 0, idleHours: 0, idleReason: '' } as EquipmentRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repMaterials, (
        <>
          {r.materials.map((m, i) => (
            <div key={m.id} style={rowGrid}>
              <label style={labelStyle}>{t.repMatName}<input value={m.name} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, name: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.quantity}<input type="number" min="0" step="any" value={m.quantity} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, quantity: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.unit}<input value={m.unit} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, unit: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repSupplier}<input value={m.supplier} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, supplier: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repDeliveryNote}<input value={m.deliveryNote} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, deliveryNote: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.status}
                <select value={m.status} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, status: ev.target.value as 'accepted' | 'rejected' } : x))} style={inputStyle}>
                  <option value="accepted">{t.repAccepted}</option>
                  <option value="rejected">{t.repMatRejected}</option>
                </select>
              </label>
              <label style={labelStyle}>{t.repConsumed}
                <input type="checkbox" checked={m.consumed} disabled={locked} onChange={(ev) => update('materials', r.materials.map((x, j) => j === i ? { ...x, consumed: ev.target.checked } : x))} />
              </label>
              <button type="button" disabled={locked} onClick={() => update('materials', r.materials.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('materials', [...r.materials, { id: uid(), name: '', quantity: 0, unit: '', supplier: '', deliveryNote: '', status: 'accepted', rejectReason: '', consumed: false } as MaterialRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repWork, (
        <>
          {r.work.map((w, i) => (
            <div key={w.id} style={rowGrid}>
              <label style={labelStyle}>{t.repActivity}<input value={w.activity} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, activity: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.location}<input value={w.location} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, location: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repActual}<input type="number" min="0" step="any" value={w.quantity} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, quantity: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.unit}<input value={w.unit} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, unit: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repCumulative}<input type="number" min="0" step="any" value={w.cumulative} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, cumulative: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repPercent}<input type="number" min="0" max="100" value={w.percent} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, percent: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repPlanned}<input type="number" min="0" step="any" value={w.planned} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, planned: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repSpecialty}
                <select value={w.specialty} disabled={locked} onChange={(ev) => update('work', r.work.map((x, j) => j === i ? { ...x, specialty: ev.target.value } : x))} style={inputStyle}>
                  {SPECIALTIES.map((s) => <option key={s} value={s}>{t['repSpec' + s[0].toUpperCase() + s.slice(1)]}</option>)}
                </select>
              </label>
              <button type="button" disabled={locked} onClick={() => update('work', r.work.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('work', [...r.work, { id: uid(), specialty: 'civil', activity: '', location: '', quantity: 0, unit: '', cumulative: 0, percent: 0, planned: 0 } as WorkRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repDelays, (
        <>
          {r.delays.map((d, i) => (
            <div key={d.id} style={rowGrid}>
              <label style={labelStyle}>{t.repDelayStart}<input type="time" value={d.startTime} disabled={locked} onChange={(ev) => update('delays', r.delays.map((x, j) => j === i ? { ...x, startTime: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repDelayEnd}<input type="time" value={d.endTime} disabled={locked} onChange={(ev) => update('delays', r.delays.map((x, j) => j === i ? { ...x, endTime: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repDelayCause}<input value={d.cause} disabled={locked} onChange={(ev) => update('delays', r.delays.map((x, j) => j === i ? { ...x, cause: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repDelayInformed}<input value={d.informedWho} disabled={locked} onChange={(ev) => update('delays', r.delays.map((x, j) => j === i ? { ...x, informedWho: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repDelayInformedWhen}<input type="time" value={d.informedWhen} disabled={locked} onChange={(ev) => update('delays', r.delays.map((x, j) => j === i ? { ...x, informedWhen: ev.target.value } : x))} style={inputStyle} /></label>
              <button type="button" disabled={locked} onClick={() => update('delays', r.delays.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('delays', [...r.delays, { id: uid(), startTime: '', endTime: '', cause: '', informedWho: '', informedWhen: '' } as DelayRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repInstructions, (
        <>
          <label style={labelStyle}>{t.repInstructions}<textarea value={r.instructions} disabled={locked} onChange={(e) => update('instructions', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} /></label>
          <label style={labelStyle}>{t.repRfis}<textarea value={r.rfis} disabled={locked} onChange={(e) => update('rfis', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} /></label>
          <label style={labelStyle}>{t.repVisitors}<textarea value={r.visitors} disabled={locked} onChange={(e) => update('visitors', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} /></label>
        </>
      ))}

      {section(t.repInspections, (
        <>
          {r.inspections.map((ins, i) => (
            <div key={ins.id} style={rowGrid}>
              <label style={labelStyle}>{t.repInspDesc}<input value={ins.description} disabled={locked} onChange={(ev) => update('inspections', r.inspections.map((x, j) => j === i ? { ...x, description: ev.target.value } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repInspResult}
                <select value={ins.result} disabled={locked} onChange={(ev) => update('inspections', r.inspections.map((x, j) => j === i ? { ...x, result: ev.target.value as 'pass' | 'fail' | 'pending' } : x))} style={inputStyle}>
                  <option value="pass">{t.repPass}</option>
                  <option value="fail">{t.repFail}</option>
                  <option value="pending">{t.repPending}</option>
                </select>
              </label>
              <label style={labelStyle}>{t.repSlump}<input type="number" min="0" value={ins.slumpMm ?? ''} disabled={locked} onChange={(ev) => update('inspections', r.inspections.map((x, j) => j === i ? { ...x, slumpMm: ev.target.value === '' ? null : Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repCubes}<input type="number" min="0" value={ins.cubesCast} disabled={locked} onChange={(ev) => update('inspections', r.inspections.map((x, j) => j === i ? { ...x, cubesCast: Number(ev.target.value) } : x))} style={inputStyle} /></label>
              <label style={labelStyle}>{t.repCubeIds}<input value={ins.cubeIds} disabled={locked} onChange={(ev) => update('inspections', r.inspections.map((x, j) => j === i ? { ...x, cubeIds: ev.target.value } : x))} style={inputStyle} /></label>
              <button type="button" disabled={locked} onClick={() => update('inspections', r.inspections.filter((_, j) => j !== i))}>{t.remove}</button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={() => update('inspections', [...r.inspections, { id: uid(), description: '', result: 'pending', slumpMm: null, cubesCast: 0, cubeIds: '' } as InspectionRow])}>{t.addRow}</button>
        </>
      ))}

      {section(t.repSafety, (
        <>
          <label style={labelStyle}>{t.repToolbox}<input value={r.safetyToolbox} disabled={locked} onChange={(e) => update('safetyToolbox', e.target.value)} style={inputStyle} /></label>
          <label style={labelStyle}>{t.repIncidents}<textarea value={r.safetyIncidents} disabled={locked} onChange={(e) => update('safetyIncidents', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} /></label>
        </>
      ))}

      {section(t.soilTitle, (
        <>
          {project && !project.soil.reportRef && (
            <p style={{ color: 'var(--danger)', fontWeight: 700 }}>{t.soilNoReport}</p>
          )}
          <label style={labelStyle}>{t.soilAsFound}<textarea value={r.soilAsFound} disabled={locked} onChange={(e) => update('soilAsFound', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} /></label>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.soilWaterToday}<input type="number" step="0.1" min="0" value={r.soilWaterM ?? ''} disabled={locked} onChange={(e) => update('soilWaterM', e.target.value === '' ? null : Number(e.target.value))} style={inputStyle} /></label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.soilFoundingBy}<input value={r.foundingAcceptedBy} disabled={locked} onChange={(e) => update('foundingAcceptedBy', e.target.value)} style={inputStyle} /></label>
            <label style={{ ...labelStyle, flex: 1, minWidth: 120 }}>{t.soilFoundingAt}<input type="time" value={r.foundingAcceptedAt} disabled={locked} onChange={(e) => update('foundingAcceptedAt', e.target.value)} style={inputStyle} /></label>
          </div>
        </>
      ))}

      {section(t.repPhotos, (
        <>
          <p style={{ color: 'var(--muted)', marginTop: 0 }}>{t.repPhotoNote}</p>
          {!locked && (
            <label style={{ display: 'block', marginBottom: '0.75rem' }}>
              <input type="file" accept="image/*" multiple onChange={(e) => void onPhotoFiles(e.target.files)} />
            </label>
          )}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {r.photos.map((ph, i) => (
              <figure key={ph.id} style={{ margin: 0, width: 140 }}>
                <img src={ph.dataUrl} alt={ph.name} style={{ width: '100%', borderRadius: 8 }} />
                <figcaption style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {new Date(ph.takenAt).toLocaleString()}
                  {ph.lat != null && ph.lng != null ? ` · ${ph.lat.toFixed(5)}, ${ph.lng.toFixed(5)}` : ''}
                </figcaption>
                {!locked && (
                  <button type="button" onClick={() => update('photos', r.photos.filter((_, j) => j !== i))}>{t.remove}</button>
                )}
              </figure>
            ))}
          </div>
        </>
      ))}

      {section(t.repTomorrow, (
        <label style={labelStyle}>
          <textarea value={r.tomorrowPlan} disabled={locked} onChange={(e) => update('tomorrowPlan', e.target.value)} style={{ ...inputStyle, minHeight: 60 }} />
        </label>
      ))}

      {section(t.repSignatures, (
        <>
          <p style={{ color: 'var(--muted)', marginTop: 0 }}>{t.repSigLabel}</p>
          {r.signatures.map((s) => (
            <p key={s.at + s.name} style={{ margin: '0.25rem 0' }}>
              {s.name} — {s.role} · {new Date(s.at).toLocaleString()}
            </p>
          ))}
          {!locked && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repSigName}
                <input value={sigName} onChange={(e) => setSigName(e.target.value)} style={inputStyle} />
              </label>
              <label style={{ ...labelStyle, flex: 1, minWidth: 140 }}>{t.repSigRole}
                <input value={sigRole} onChange={(e) => setSigRole(e.target.value)} style={inputStyle} />
              </label>
              <button type="button" disabled={!sigName.trim()} onClick={() => {
                update('signatures', [...r.signatures, { name: sigName.trim(), role: sigRole.trim(), at: nowISO() }])
                setSigName(''); setSigRole('')
              }}>{t.repSigAdd}</button>
            </div>
          )}
        </>
      ))}

      {locked && (
        <fieldset style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', marginBottom: '0.75rem' }}>
          <legend style={{ fontWeight: 700 }}>{t.repAddendum}</legend>
          {r.addenda.map((a) => (
            <p key={a.at} style={{ margin: '0.25rem 0' }}><strong>{new Date(a.at).toLocaleString()} — {a.by}:</strong> {a.text}</p>
          ))}
          <label style={labelStyle}>{t.repAddendumText}
            <textarea value={addendumText} onChange={(e) => setAddendumText(e.target.value)} style={{ ...inputStyle, minHeight: 60 }} />
          </label>
          <button type="button" disabled={!addendumText.trim()} onClick={() => {
            void store.addAddendum(r.id, r.author, addendumText.trim()).then((updated) => {
              if (updated) { setR(updated); setAddendumText('') }
            })
          }}>{t.repAddAddendum}</button>
        </fieldset>
      )}

      {Object.keys(errors).length > 0 && (
        <p style={{ color: 'var(--danger)', fontWeight: 700 }} role="alert">{t.repValidation}</p>
      )}
      {savedNote && <p style={{ color: 'green' }} role="status">{savedNote}</p>}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {!locked && <button type="submit" className="primary">{t.save}</button>}
        {!locked && r.status === 'draft' && (
          <button type="button" className="gold" onClick={() => { void save('submitted').then((s) => s && onSaved(s)) }}>{t.repSubmit}</button>
        )}
        {!locked && r.status === 'submitted' && (
          <>
            <button type="button" className="gold" onClick={() => { void save('approved').then((s) => s && onSaved(s)) }}>{t.repApprove}</button>
            <button type="button" onClick={() => {
              const reason = rejectReason || prompt(t.repRejectionReason) || ''
              setRejectReason(reason)
              void save('rejected').then((s) => {
                if (s) { void store.saveReport({ ...s, rejectionReason: reason }).then((u) => onSaved(u)) }
              })
            }}>{t.repReject}</button>
          </>
        )}
        {r.status === 'rejected' && !locked && (
          <button type="button" onClick={() => { void save('draft').then((s) => s && onSaved(s)) }}>{t.repDraft}</button>
        )}
        <button type="button" onClick={() => { void save().then((s) => s && onView(s)) }}>{t.repView}</button>
        <button type="button" onClick={onCancel}>{t.back}</button>
      </div>
    </form>
  )
}
