// Report view page: read-only report with the #cvedr-print-area block used
// by the PDF/print export, plus Excel / CSV / copy-as-text / WhatsApp.
import { useState } from 'react'
import type { Dict, Lang } from '../i18n/index.ts'
import type { Project, Report } from '../data/types.ts'
import {
  copyReportText, downloadCsv, downloadExcel, printReport, whatsappShareUrl,
} from '../exports/exports.ts'
import { codeLabel } from '../exports/exports.ts'

interface Props {
  t: Dict
  lang: Lang
  report: Report
  project: Project | null
  onBack: () => void
  onEdit: () => void
}

export default function ReportView({ t, lang, report: r, project, onBack, onEdit }: Props) {
  const [copied, setCopied] = useState(false)
  const manHours = r.labour.reduce((s, l) => s + l.count * (l.hours + l.overtimeHours), 0)
  const statusKey = r.status === 'draft' ? 'repDraft' : r.status === 'submitted' ? 'repSubmitted' : r.status === 'approved' ? 'repApproved' : 'repRejected'

  const table = (head: string[], rows: (string | number)[][]) => (
    <table>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>{row.map((c, j) => <td key={j}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <button type="button" className="primary" onClick={printReport}>{t.expPdf}</button>
        <button type="button" onClick={() => downloadExcel(r, project)}>{t.expExcel}</button>
        <button type="button" onClick={() => downloadCsv(r, project)}>{t.expCsv}</button>
        <button type="button" onClick={() => { void copyReportText(r, project, lang).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }) }}>{t.expCopy}</button>
        <a href={whatsappShareUrl(r, project, lang)} target="_blank" rel="noreferrer">
          <button type="button">{t.expWhatsApp}</button>
        </a>
        <button type="button" onClick={onEdit}>{t.repEdit}</button>
        <button type="button" onClick={onBack}>{t.repBack}</button>
      </div>
      {copied && <p style={{ color: 'green' }} role="status">{t.expCopied}</p>}

      <div id="cvedr-print-area" className="card">
        <h1>CVEDR — {t.repTitle} #{r.number}</h1>
        <p>
          <strong>{project?.name ?? ''}</strong> · {r.date} · {t[statusKey]}
        </p>
        <p>
          {t.repAuthor}: {r.author}
          {r.client ? ` · ${t.repClient}: ${r.client}` : ''}
          {r.consultant ? ` · ${t.repConsultant}: ${r.consultant}` : ''}
          {r.contractor ? ` · ${t.repContractor}: ${r.contractor}` : ''}
        </p>
        {project && (
          <p style={{ color: 'var(--muted)' }}>
            {codeLabel(project.code)} — {t.projCodeLabel}
          </p>
        )}

        <h2>{t.repWeather}</h2>
        <p>
          {t.repWeatherAm}: {r.weatherAm || '—'} · {t.repWeatherPm}: {r.weatherPm || '—'}
          {r.temperatureC != null ? ` · ${r.temperatureC}°C` : ''}
          {r.rainfallMm != null ? ` · ${r.rainfallMm} mm` : ''}
          {r.wind ? ` · ${r.wind}` : ''}
          {r.weatherHoursLost ? ` · ${t.repHoursLost}: ${r.weatherHoursLost}h` : ''}
        </p>

        <h2>{t.repLabour} — {manHours} {t.repManHours}</h2>
        {r.labour.length ? table(
          [t.repTrade, t.count, t.hours, t.repOvertime, t.repSubcontractor],
          r.labour.map((l) => [t['trade' + l.trade[0].toUpperCase() + l.trade.slice(1)] ?? l.trade, l.count, l.hours, l.overtimeHours, l.subcontractor]),
        ) : <p>—</p>}

        <h2>{t.repEquipment}</h2>
        {r.equipment.length ? table(
          [t.repEquipName, t.repWorkingHours, t.repIdleHours, t.repIdleReason],
          r.equipment.map((e) => [e.name, e.workingHours, e.idleHours, e.idleReason]),
        ) : <p>—</p>}

        <h2>{t.repMaterials}</h2>
        {r.materials.length ? table(
          [t.repMatName, t.quantity, t.unit, t.repSupplier, t.repDeliveryNote, t.status],
          r.materials.map((m) => [m.name, m.quantity, m.unit, m.supplier, m.deliveryNote, m.status === 'accepted' ? t.repAccepted : t.repMatRejected]),
        ) : <p>—</p>}

        <h2>{t.repWork}</h2>
        {r.work.length ? table(
          [t.repActivity, t.location, t.repActual, t.unit, t.repCumulative, t.repPercent, t.repPlanned],
          r.work.map((w) => [w.activity, w.location, w.quantity, w.unit, w.cumulative, `${w.percent}%`, w.planned]),
        ) : <p>—</p>}

        {r.delays.length > 0 && (
          <>
            <h2>{t.repDelays}</h2>
            {table(
              [t.repDelayStart, t.repDelayEnd, t.repDelayCause, t.repDelayInformed, t.repDelayInformedWhen],
              r.delays.map((d) => [d.startTime, d.endTime, d.cause, d.informedWho, d.informedWhen]),
            )}
          </>
        )}

        {(r.instructions || r.rfis || r.visitors) && (
          <>
            <h2>{t.repInstructions}</h2>
            {r.instructions && <p>{r.instructions}</p>}
            {r.rfis && <p><strong>{t.repRfis}:</strong> {r.rfis}</p>}
            {r.visitors && <p><strong>{t.repVisitors}:</strong> {r.visitors}</p>}
          </>
        )}

        {r.inspections.length > 0 && (
          <>
            <h2>{t.repInspections}</h2>
            {table(
              [t.repInspDesc, t.repInspResult, t.repSlump, t.repCubes, t.repCubeIds],
              r.inspections.map((i) => [i.description, i.result === 'pass' ? t.repPass : i.result === 'fail' ? t.repFail : t.repPending, i.slumpMm ?? '—', i.cubesCast, i.cubeIds]),
            )}
          </>
        )}

        {(r.safetyToolbox || r.safetyIncidents) && (
          <>
            <h2>{t.repSafety}</h2>
            {r.safetyToolbox && <p><strong>{t.repToolbox}:</strong> {r.safetyToolbox}</p>}
            {r.safetyIncidents && <p>{r.safetyIncidents}</p>}
          </>
        )}

        {(r.soilAsFound || r.soilWaterM != null) && (
          <>
            <h2>{t.soilTitle}</h2>
            {r.soilAsFound && <p>{r.soilAsFound}</p>}
            {r.soilWaterM != null && <p>{t.soilWaterToday}: {r.soilWaterM} m</p>}
            {r.foundingAcceptedBy && <p>{t.soilFoundingBy}: {r.foundingAcceptedBy} {r.foundingAcceptedAt}</p>}
          </>
        )}

        {r.photos.length > 0 && (
          <>
            <h2>{t.repPhotos}</h2>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {r.photos.map((ph) => (
                <figure key={ph.id} style={{ margin: 0, width: 160 }}>
                  <img src={ph.dataUrl} alt={ph.name} style={{ width: '100%', borderRadius: 8 }} />
                  <figcaption style={{ fontSize: '0.75rem' }}>{new Date(ph.takenAt).toLocaleString()}</figcaption>
                </figure>
              ))}
            </div>
          </>
        )}

        {r.tomorrowPlan && (
          <>
            <h2>{t.repTomorrow}</h2>
            <p>{r.tomorrowPlan}</p>
          </>
        )}

        {r.signatures.length > 0 && (
          <>
            <h2>{t.repSignatures}</h2>
            {r.signatures.map((s) => (
              <p key={s.at + s.name}>{s.name} — {s.role} · {new Date(s.at).toLocaleString()}</p>
            ))}
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{t.repSigLabel}</p>
          </>
        )}

        {r.addenda.length > 0 && (
          <>
            <h2>{t.repAddendum}</h2>
            {r.addenda.map((a) => (
              <p key={a.at}><strong>{new Date(a.at).toLocaleString()} — {a.by}:</strong> {a.text}</p>
            ))}
          </>
        )}

        <p className="print-disclaimer">{t.disclaimer}</p>
        {r.aiDraft && <p className="print-disclaimer">AI-generated draft — not yet approved. The author must read, correct and approve it before issue.</p>}
      </div>
    </div>
  )
}
