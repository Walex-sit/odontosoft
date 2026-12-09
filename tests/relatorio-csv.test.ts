import { describe, expect, it } from 'vitest'

import {
  buildCsvContent,
  escapeCsvCell,
  getNextDayIso,
  isWithinDateRange,
} from '../app/lib/relatorio-csv'

describe('RelatorioModal CSV escaping & formula injection protection', () => {
  it('returns empty string for null or undefined', () => {
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
  })

  it('prefixes formula-triggering characters (=, +, -, @) with a single quote', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(escapeCsvCell('+1234')).toBe("'+1234")
    expect(escapeCsvCell('-1234')).toBe("'-1234")
    expect(escapeCsvCell('@cmd')).toBe("'@cmd")
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1")
    expect(escapeCsvCell('\t-1+1')).toBe("'\t-1+1")
  })

  it('quotes cells containing delimiter (;), comma, quotes, or newlines', () => {
    expect(escapeCsvCell('a;b')).toBe('"a;b"')
    expect(escapeCsvCell('a,b')).toBe('"a,b"')
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""')
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\nline2"')
    expect(escapeCsvCell('line1\rline2')).toBe('"line1\nline2"')
  })

  it('builds CSV with UTF-8 BOM, semicolon delimiter, and CRLF line endings', () => {
    const csv = buildCsvContent(['Nome', 'Obs'], [['Ana', '=1+1']])
    expect(csv).toBe("\uFEFFNome;Obs\r\nAna;'=1+1")
  })
})

describe('RelatorioModal date bounds & America/Sao_Paulo timezone', () => {
  it('computes next day ISO across month, leap-year, and year boundaries', () => {
    expect(getNextDayIso('2026-12-07')).toBe('2026-12-08')
    expect(getNextDayIso('2026-01-31')).toBe('2026-02-01')
    expect(getNextDayIso('2024-02-28')).toBe('2024-02-29')
    expect(getNextDayIso('2024-02-29')).toBe('2024-03-01')
    expect(getNextDayIso('2026-12-31')).toBe('2027-01-01')
  })

  it('respects America/Sao_Paulo (-03:00) boundaries for isWithinDateRange', () => {
    // 2026-12-08T02:59:59Z == 2026-12-07 23:59:59 in America/Sao_Paulo
    expect(isWithinDateRange('2026-12-08T02:59:59Z', '2026-12-07', '2026-12-07')).toBe(true)
    // 2026-12-08T03:00:00Z == 2026-12-08 00:00:00 in America/Sao_Paulo
    expect(isWithinDateRange('2026-12-08T03:00:00Z', '2026-12-07', '2026-12-07')).toBe(false)
    // Invalid or empty inputs
    expect(isWithinDateRange(null, '2026-12-07', '2026-12-07')).toBe(false)
    expect(isWithinDateRange('invalid-date', '2026-12-07', '2026-12-07')).toBe(false)
  })
})
