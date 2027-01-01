// XLSX export via SheetJS (SPEC §5: Excel via SheetJS, live formulas).
// One implementation shared by the quotes and templates modules — the
// previous dependency-free hand-rolled ZIP writer is gone.
// API kept identical to the old writer so callers do not change:
//   XlsxCell  = string | number | null | { f: 'C2*E2', v: 123 }  (live formula)
//   XlsxSheet = { name, rows, wideCols? }
//   buildXlsx(sheets) -> Blob (.xlsx, valid ZIP, formulas recalculated on open)
//   downloadXlsx(filename, sheets) -> triggers a browser download.
// Note: the free SheetJS build does not write cell styles, so the header
// row is no longer bolded — values and live formulas are unaffected.

import * as XLSX from 'xlsx'

export type XlsxCell = string | number | null | { f: string; v: number }

export interface XlsxSheet {
  name: string
  rows: XlsxCell[][]
  /** 0-based indexes of columns to widen. */
  wideCols?: number[]
}

/** Build a .xlsx Blob from sheets. Formula cells carry { f, v }: Excel /
 *  Google Sheets recalculate them on open; `v` is the cached value. */
export function buildXlsx(sheets: XlsxSheet[]): Blob {
  const wb = XLSX.utils.book_new()
  for (const sheet of sheets) {
    const aoa: unknown[][] = sheet.rows.map((row) =>
      row.map((c) => {
        if (c !== null && typeof c === 'object') return { f: c.f, v: c.v }
        return c
      }),
    )
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    const maxCols = sheet.rows.reduce((m, r) => Math.max(m, r.length), 0)
    ws['!cols'] = Array.from({ length: maxCols }, (_, i) => ({
      wch: (sheet.wideCols ?? []).includes(i) ? 24 : 13,
    }))
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31))
  }
  // SheetJS 0.18.5 returns an ArrayBuffer for type:'array' (despite the
  // declared Uint8Array return type), so cast to ArrayBuffer directly.
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

export function downloadXlsx(filename: string, sheets: XlsxSheet[]): void {
  const blob = buildXlsx(sheets)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
