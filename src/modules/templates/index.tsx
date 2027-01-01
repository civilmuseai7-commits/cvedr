// CVEDR templates library — 17 templates in 6 sections, "what's inside"
// page with a real preview, PDF (print) + Excel (live formulas) downloads.
// 2 templates are free in guest mode (daily report + receipt voucher).
// No payment UI anywhere. Self-contained: props only.
import { useState } from 'react'
import { STRINGS } from './strings.ts'
import { downloadXlsx, type XlsxCell } from './xlsx.ts'

type Lang = 'ar' | 'en' | 'es' | 'fr' | 'hi'

function resolveLang(p?: string): Lang {
  const l = (p ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'ar')) as Lang
  return ['ar', 'en', 'es', 'fr', 'hi'].includes(l) ? l : 'ar'
}

type Section = 'reports' | 'finance' | 'letters' | 'safety' | 'stock' | 'handover'

interface TemplateDef {
  id: string
  section: Section
  free: boolean
  /** Shared field keys (see strings.ts f_*). */
  fields: string[]
  /** Has quantity × price rows with live Excel formulas. */
  numeric: boolean
}

const TEMPLATES: TemplateDef[] = [
  { id: 'daily', section: 'reports', free: true, numeric: false, fields: ['f_date', 'f_project', 'f_weather', 'f_labour', 'f_equipment', 'f_materials', 'f_workDone', 'f_delay', 'f_notes', 'f_engineer', 'f_signature'] },
  { id: 'weekly', section: 'reports', free: false, numeric: false, fields: ['f_period', 'f_project', 'f_progress', 'f_labour', 'f_equipment', 'f_materials', 'f_notes', 'f_engineer'] },
  { id: 'diary', section: 'reports', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_weather', 'f_workDone', 'f_notes', 'f_signature'] },
  { id: 'inspection', section: 'reports', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_location', 'f_checkItem', 'f_status', 'f_remark', 'f_engineer', 'f_signature'] },
  { id: 'receipt', section: 'finance', free: true, numeric: true, fields: ['f_voucherNo', 'f_date', 'f_payer', 'f_receiver', 'f_amount', 'f_description', 'f_signature'] },
  { id: 'payment', section: 'finance', free: false, numeric: true, fields: ['f_voucherNo', 'f_date', 'f_payer', 'f_receiver', 'f_amount', 'f_description', 'f_signature'] },
  { id: 'certificate', section: 'finance', free: false, numeric: true, fields: ['f_certificateNo', 'f_period', 'f_project', 'f_contractor', 'f_boqNo', 'f_description', 'f_qty', 'f_unit', 'f_unitPrice', 'f_amount', 'f_prevAmount', 'f_thisAmount', 'f_cumulative', 'f_tax', 'f_net'] },
  { id: 'boq', section: 'finance', free: false, numeric: true, fields: ['f_boqNo', 'f_description', 'f_qty', 'f_unit', 'f_unitPrice', 'f_amount', 'f_progress', 'f_total'] },
  { id: 'rfi', section: 'letters', free: false, numeric: false, fields: ['f_rfiNo', 'f_date', 'f_project', 'f_subject', 'f_description', 'f_sender', 'f_reply', 'f_deadline'] },
  { id: 'ncr', section: 'letters', free: false, numeric: false, fields: ['f_ncrNo', 'f_date', 'f_project', 'f_location', 'f_description', 'f_action', 'f_engineer', 'f_signature'] },
  { id: 'instruction', section: 'letters', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_subject', 'f_description', 'f_action', 'f_engineer', 'f_contractor', 'f_signature'] },
  { id: 'transmittal', section: 'letters', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_sender', 'f_receiver', 'f_subject', 'f_attachments', 'f_signature'] },
  { id: 'safety', section: 'safety', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_location', 'f_checkItem', 'f_status', 'f_remark', 'f_engineer', 'f_signature'] },
  { id: 'incident', section: 'safety', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_location', 'f_incident', 'f_injured', 'f_action', 'f_witness', 'f_signature'] },
  { id: 'receiptNote', section: 'stock', free: false, numeric: true, fields: ['f_deliveryNo', 'f_date', 'f_project', 'f_supplier', 'f_stockItem', 'f_qty', 'f_unit', 'f_unitPrice', 'f_amount', 'f_receiver'] },
  { id: 'stockCount', section: 'stock', free: false, numeric: true, fields: ['f_date', 'f_project', 'f_stockItem', 'f_in', 'f_out', 'f_balance', 'f_unit', 'f_notes'] },
  { id: 'handover', section: 'handover', free: false, numeric: false, fields: ['f_date', 'f_project', 'f_handover', 'f_description', 'f_defects', 'f_engineer', 'f_contractor', 'f_witness', 'f_signature'] },
]

const SECTIONS: Section[] = ['reports', 'finance', 'letters', 'safety', 'stock', 'handover']

function sampleFor(field: string): string {
  if (field === 'f_date' || field === 'f_period') return '2027-01-01'
  if (field === 'f_qty' || field === 'f_in' || field === 'f_out' || field === 'f_balance') return '100'
  if (field === 'f_unitPrice' || field === 'f_amount' || field === 'f_total' || field === 'f_tax' || field === 'f_net' || field === 'f_prevAmount' || field === 'f_thisAmount' || field === 'f_cumulative') return '1,000'
  if (field === 'f_progress') return '45%'
  if (field === 'f_unit') return 'm³'
  return '—'
}

export function TemplatesModule(props: { lang?: string; guest?: boolean }) {
  const lang = resolveLang(props.lang)
  const t = STRINGS[lang]
  const guest = props.guest ?? false
  const [openId, setOpenId] = useState<string | null>(null)

  const canUse = (tpl: TemplateDef) => !guest || tpl.free

  const downloadExcel = (tpl: TemplateDef) => {
    const header: XlsxCell[] = tpl.fields.map((f) => t[f] ?? f)
    const rows: XlsxCell[][] = [header]
    if (tpl.numeric && tpl.fields.includes('f_qty') && tpl.fields.includes('f_unitPrice')) {
      // Sample priced rows with live formulas: amount = qty × unit price.
      const qi = tpl.fields.indexOf('f_qty')
      const pi = tpl.fields.indexOf('f_unitPrice')
      const ai = tpl.fields.indexOf('f_amount')
      const col = (i: number) => String.fromCharCode(65 + i)
      for (let k = 0; k < 3; k++) {
        const r = k + 2
        const row: XlsxCell[] = tpl.fields.map((f) => sampleFor(f))
        row[qi] = 10 * (k + 1)
        row[pi] = 500
        if (ai >= 0) row[ai] = { f: `${col(qi)}${r}*${col(pi)}${r}`, v: 10 * (k + 1) * 500 }
        rows.push(row)
      }
      if (ai >= 0) {
        const totalRow: XlsxCell[] = tpl.fields.map(() => null)
        totalRow[0] = t.f_total
        totalRow[ai] = { f: `SUM(${col(ai)}2:${col(ai)}4)`, v: 30000 }
        rows.push(totalRow)
      }
    } else {
      rows.push(tpl.fields.map((f) => sampleFor(f)))
    }
    downloadXlsx(`cvedr-template-${tpl.id}.xlsx`, [
      { name: (t[`tpl_${tpl.id}_title`] ?? tpl.id).slice(0, 31), rows, wideCols: [1, 5] },
    ])
  }

  const downloadPdf = (tpl: TemplateDef) => {
    const w = window.open('', '_blank')
    if (!w) return
    const title = t[`tpl_${tpl.id}_title`] ?? tpl.id
    const rowsHtml = tpl.fields
      .map((f) => `<tr><td>${t[f] ?? f}</td><td>${sampleFor(f)}</td></tr>`)
      .join('')
    w.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:system-ui,Arial,sans-serif;margin:2rem;color:#1a2433}h1{color:#0b1f3a}table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{border:1px solid #999;padding:.4rem .6rem;text-align:start}th{background:#0b1f3a;color:#fff}@media print{button{display:none}}</style></head><body><h1>CVEDR — ${title}</h1><p>${t[`tpl_${tpl.id}_desc`] ?? ''}</p><table><tr><th>${t.preview}</th><th>—</th></tr>${rowsHtml}</table><button onclick="window.print()">🖨 ${t.downloadPdf}</button></body></html>`,
    )
    w.document.close()
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>{t.title}</h1>
      <p style={{ color: 'var(--muted)' }}>{t.subtitle}</p>
      {guest && (
        <p style={{ background: '#fdf3d7', border: '1px solid var(--gold)', borderRadius: 8, padding: '0.75rem 1rem' }}>
          {t.guestNote}
        </p>
      )}

      {SECTIONS.map((sec) => {
        const list = TEMPLATES.filter((x) => x.section === sec)
        return (
          <section key={sec} style={{ marginBottom: '1.5rem' }}>
            <h2>{t[`sec_${sec}`] ?? sec}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
              {list.map((tpl) => {
                const open = openId === tpl.id
                const usable = canUse(tpl)
                return (
                  <div key={tpl.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'start' }}>
                      <h3 style={{ margin: 0 }}>{t[`tpl_${tpl.id}_title`] ?? tpl.id}</h3>
                      {tpl.free ? (
                        <span style={{ background: 'var(--gold)', color: 'var(--navy-deep)', borderRadius: 999, padding: '0.1rem 0.6rem', fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {t.freeTag}
                        </span>
                      ) : guest ? (
                        <span style={{ color: 'var(--muted)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{t.needsAccount}</span>
                      ) : null}
                    </div>
                    <p style={{ color: 'var(--muted)', fontSize: '0.9rem', margin: '0.5rem 0' }}>
                      {t[`tpl_${tpl.id}_desc`] ?? ''}
                    </p>
                    <button type="button" onClick={() => setOpenId(open ? null : tpl.id)} aria-expanded={open}>
                      {open ? t.collapse : `${t.whatsInside} (${t.expand})`}
                    </button>
                    {open && (
                      <div style={{ marginTop: '0.75rem' }}>
                        <h4 style={{ margin: '0 0 0.4rem' }}>{t.preview}</h4>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                          <tbody>
                            {tpl.fields.map((f) => (
                              <tr key={f} style={{ borderTop: '1px solid var(--border)' }}>
                                <td style={{ padding: '0.3rem 0.4rem', fontWeight: 600 }}>{t[f] ?? f}</td>
                                <td style={{ padding: '0.3rem 0.4rem', color: 'var(--muted)' }} dir="ltr">{sampleFor(f)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                          <button type="button" className="gold" disabled={!usable} onClick={() => downloadPdf(tpl)}>
                            {t.downloadPdf}
                          </button>
                          <button type="button" disabled={!usable} onClick={() => downloadExcel(tpl)}>
                            {t.downloadXl}
                          </button>
                        </div>
                        {!usable && <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.needsAccount}</p>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export const MODULE = {
  id: 'templates',
  navSection: 'tools' as const,
  order: 12,
  titleKey: 'navTemplates',
  component: TemplatesModule,
}
