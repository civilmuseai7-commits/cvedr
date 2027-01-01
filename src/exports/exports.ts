// Exports: report PDF (print stylesheet), Excel (SheetJS), CSV, copy-as-text,
// WhatsApp share (wa.me link). No secrets, no payment UI.
import * as XLSX from 'xlsx'
import type { Project, Report } from '../data/types.ts'
import { DESIGN_CODES } from '../data/types.ts'

export function codeLabel(codeId: string): string {
  return DESIGN_CODES.find((c) => c.id === codeId)?.label ?? codeId
}

/** Plain-text version of a daily report (copy + WhatsApp). */
export function reportToText(r: Report, p: Project | null, lang: string): string {
  const lines: string[] = []
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  lines.push(`CVEDR — ${L('تقرير يومي', 'Daily Report')} #${r.number}`)
  if (p) lines.push(`${L('المشروع', 'Project')}: ${p.name}`)
  lines.push(`${L('التاريخ', 'Date')}: ${r.date}  |  ${L('الحالة', 'Status')}: ${r.status}`)
  if (r.author) lines.push(`${L('المعدّ', 'Author')}: ${r.author}`)
  lines.push('')
  const manHours = r.labour.reduce((s, l) => s + l.count * l.hours + l.count * l.overtimeHours, 0)
  lines.push(`${L('العمالة', 'Labour')}: ${r.labour.reduce((s, l) => s + l.count, 0)} ${L('عامل', 'workers')} — ${manHours} ${L('ساعة عمل', 'man-hours')}`)
  for (const l of r.labour) {
    lines.push(`  • ${l.trade}${l.subcontractor ? ` (${l.subcontractor})` : ''}: ${l.count} × ${l.hours}h${l.overtimeHours ? ` +${l.overtimeHours}h` : ''}`)
  }
  lines.push('')
  lines.push(`${L('المعدات', 'Equipment')}:`)
  for (const e of r.equipment) {
    lines.push(`  • ${e.name}: ${e.workingHours}h ${L('عمل', 'working')}, ${e.idleHours}h ${L('توقف', 'idle')}${e.idleReason ? ` — ${e.idleReason}` : ''}`)
  }
  lines.push('')
  lines.push(`${L('الأعمال المنفذة', 'Work completed')}:`)
  for (const w of r.work) {
    lines.push(`  • ${w.activity} — ${w.location}: ${w.quantity} ${w.unit} (${L('تراكمي', 'cumulative')} ${w.cumulative}, ${w.percent}%)`)
  }
  lines.push('')
  if (r.delays.length) {
    lines.push(`${L('التأخيرات', 'Delays')}:`)
    for (const d of r.delays) {
      lines.push(`  • ${d.startTime}–${d.endTime}: ${d.cause} (${L('أُبلغ', 'informed')}: ${d.informedWho} ${d.informedWhen})`)
    }
    lines.push('')
  }
  if (r.tomorrowPlan) lines.push(`${L('خطة الغد', "Tomorrow's plan")}: ${r.tomorrowPlan}`)
  lines.push('')
  lines.push(L(
    'CVEDR أداة تسجيل وتقارير — لا يقدم تصميماً هندسياً أو شهادة مطابقة. الكود المذكور هو الكود الذي ذكره المستخدم ولم يتحقق منه CVEDR.',
    'CVEDR is a site-record and reporting tool — it does not provide engineering design or compliance certification. The code shown is the code stated by the user, not verified by CVEDR.',
  ))
  return lines.join('\n')
}

/** CSV builder for a report's rows. */
export function reportToCsv(r: Report, p: Project | null): string {
  const esc = (v: string | number | null | undefined): string => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows: (string | number)[][] = [
    ['CVEDR', 'Daily Report', r.number, r.date, p?.name ?? '', r.status],
    [],
    ['Labour', 'Trade', 'Count', 'Hours', 'Overtime', 'Subcontractor'],
    ...r.labour.map((l) => ['Labour', l.trade, l.count, l.hours, l.overtimeHours, l.subcontractor]),
    [],
    ['Equipment', 'Name', 'Working h', 'Idle h', 'Idle reason'],
    ...r.equipment.map((e) => ['Equipment', e.name, e.workingHours, e.idleHours, e.idleReason]),
    [],
    ['Materials', 'Material', 'Qty', 'Unit', 'Supplier', 'Delivery note', 'Status'],
    ...r.materials.map((m) => ['Materials', m.name, m.quantity, m.unit, m.supplier, m.deliveryNote, m.status]),
    [],
    ['Work', 'Activity', 'Location', 'Qty', 'Unit', 'Cumulative', '%'],
    ...r.work.map((w) => ['Work', w.activity, w.location, w.quantity, w.unit, w.cumulative, w.percent]),
    [],
    ['Delays', 'Start', 'End', 'Cause', 'Informed who', 'Informed when'],
    ...r.delays.map((d) => ['Delays', d.startTime, d.endTime, d.cause, d.informedWho, d.informedWhen]),
  ]
  return rows.map((row) => row.map(esc).join(',')).join('\n')
}

function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsv(r: Report, p: Project | null): void {
  download(`cvedr-report-${r.number}-${r.date}.csv`, reportToCsv(r, p), 'text/csv;charset=utf-8')
}

export async function copyReportText(r: Report, p: Project | null, lang: string): Promise<void> {
  const text = reportToText(r, p, lang)
  await navigator.clipboard.writeText(text)
}

/** WhatsApp share: wa.me link with the encoded report text. */
export function whatsappShareUrl(r: Report, p: Project | null, lang: string): string {
  return `https://wa.me/?text=${encodeURIComponent(reportToText(r, p, lang))}`
}

/** Excel export via SheetJS — one sheet per section, live SUM formulas. */
export function downloadExcel(r: Report, p: Project | null): void {
  const wb = XLSX.utils.book_new()
  const header = [
    ['CVEDR — Daily Report', `#${r.number}`, r.date, p?.name ?? '', r.status],
    ['Project code (stated by user — not verified by CVEDR)', p ? codeLabel(p.code) : ''],
  ]
  const labourRows = r.labour.map((l) => [
    'Labour', l.trade, l.count, l.hours, l.overtimeHours,
    l.count * (l.hours + l.overtimeHours), l.subcontractor,
  ])
  const labourTotalRow = header.length + 3 + labourRows.length // 1-based Excel row of the total row
  const labourSheet = XLSX.utils.aoa_to_sheet([
    ...header, [],
    ['Labour', 'Trade', 'Count', 'Hours', 'Overtime', 'Man-hours', 'Subcontractor'],
    ...labourRows,
    ['Total man-hours', '', '', '', '', { f: `SUM(F${header.length + 3}:F${labourTotalRow - 1})` }, ''],
  ])
  XLSX.utils.book_append_sheet(wb, labourSheet, 'Labour')

  const workSheet = XLSX.utils.aoa_to_sheet([
    ...header, [],
    ['Work', 'Activity', 'Location', 'Qty', 'Unit', 'Cumulative', '% complete', 'Planned'],
    ...r.work.map((w) => ['Work', w.activity, w.location, w.quantity, w.unit, w.cumulative, w.percent, w.planned]),
  ])
  XLSX.utils.book_append_sheet(wb, workSheet, 'Work')

  const matSheet = XLSX.utils.aoa_to_sheet([
    ...header, [],
    ['Materials', 'Material', 'Qty', 'Unit', 'Supplier', 'Delivery note', 'Status'],
    ...r.materials.map((m) => ['Materials', m.name, m.quantity, m.unit, m.supplier, m.deliveryNote, m.status]),
  ])
  XLSX.utils.book_append_sheet(wb, matSheet, 'Materials')

  const equipSheet = XLSX.utils.aoa_to_sheet([
    ...header, [],
    ['Equipment', 'Name', 'Owned/Hired', 'Working h', 'Idle h', 'Idle reason'],
    ...r.equipment.map((e) => ['Equipment', e.name, e.owned ? 'Owned' : 'Hired', e.workingHours, e.idleHours, e.idleReason]),
  ])
  XLSX.utils.book_append_sheet(wb, equipSheet, 'Equipment')

  const delaysSheet = XLSX.utils.aoa_to_sheet([
    ...header, [],
    ['Delays', 'Start', 'End', 'Cause', 'Informed who', 'Informed when'],
    ...r.delays.map((d) => ['Delays', d.startTime, d.endTime, d.cause, d.informedWho, d.informedWhen]),
  ])
  XLSX.utils.book_append_sheet(wb, delaysSheet, 'Delays')

  XLSX.writeFile(wb, `cvedr-report-${r.number}-${r.date}.xlsx`)
}

const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  #cvedr-print-area, #cvedr-print-area * { visibility: visible; }
  #cvedr-print-area { position: absolute; inset: 0; padding: 16px; color: #000; background: #fff; }
  #cvedr-print-area h1, #cvedr-print-area h2 { color: #0b1f3a; }
  #cvedr-print-area table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  #cvedr-print-area th, #cvedr-print-area td { border: 1px solid #999; padding: 4px 6px; text-align: start; font-size: 12px; }
  #cvedr-print-area .print-disclaimer { font-size: 11px; color: #444; border-top: 1px solid #999; margin-top: 16px; padding-top: 8px; }
}
`

/** PDF export = print stylesheet: the report view renders a #cvedr-print-area
 *  block; this injects the print CSS once and calls window.print(). */
export function printReport(): void {
  if (!document.getElementById('cvedr-print-css')) {
    const style = document.createElement('style')
    style.id = 'cvedr-print-css'
    style.textContent = PRINT_CSS
    document.head.appendChild(style)
  }
  window.print()
}
