export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  let str = String(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  if (/^[ \t]*[=+\-@]/.test(str)) {
    str = `'${str}`
  }
  if (/[;"\n,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(';')
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(';'))
  // UTF-8 BOM para compatibilidade com Excel (acentos e caracteres especiais)
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n')
}

export function getNextDayIso(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return next.toISOString().slice(0, 10)
}

export function isWithinDateRange(iso: string | null | undefined, startDate: string, endDate: string): boolean {
  if (!iso) return false
  const itemDate = new Date(iso)
  if (Number.isNaN(itemDate.getTime())) return false
  const dateInSp = itemDate.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  return dateInSp >= startDate && dateInSp <= endDate
}
