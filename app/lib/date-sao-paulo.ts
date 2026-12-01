export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

export type DashboardPeriodKey = '7d' | '30d' | 'mes_atual' | 'mes_anterior';

export interface DateRangeSaoPaulo {
  key: DashboardPeriodKey;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startIso: string;  // ISO-8601 with -03:00 offset
  endIso: string;    // ISO-8601 with -03:00 offset
  prevStartDate: string;
  prevEndDate: string;
  prevStartIso: string;
  prevEndIso: string;
  days: number;
}

/**
 * Returns the YYYY-MM-DD string for a Date in America/Sao_Paulo.
 */
export function toSaoPauloDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns the current hour (0-23) in America/Sao_Paulo.
 */
export function getSaoPauloHour(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const hour = Number.parseInt(hourStr, 10);
  return Number.isNaN(hour) ? 12 : hour % 24;
}

/**
 * Formats a Date as HH:MM in America/Sao_Paulo.
 */
export function formatSaoPauloTime(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Formats a Date as long pt-BR date in America/Sao_Paulo (e.g. "segunda-feira, 1 de dezembro").
 */
export function formatSaoPauloHeaderDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

/**
 * Adds N calendar days to a YYYY-MM-DD string safely (UTC noon anchor avoids DST edge cases).
 */
export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLastDayOfMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0, 12, 0, 0)).getUTCDate();
}

function daysBetweenInclusive(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const start = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const end = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

/**
 * Computes current & previous date ranges in America/Sao_Paulo (-03:00).
 */
export function getPeriodRangeSaoPaulo(
  key: DashboardPeriodKey,
  referenceDate: Date = new Date()
): DateRangeSaoPaulo {
  const today = toSaoPauloDateString(referenceDate);
  const [year, month] = today.split('-').map(Number);

  let startDate = today;
  let endDate = today;
  let prevStartDate = today;
  let prevEndDate = today;
  let label = 'Últimos 30 dias';

  if (key === '7d') {
    label = 'Últimos 7 dias';
    startDate = addDaysToDateString(today, -6);
    endDate = today;
    prevEndDate = addDaysToDateString(startDate, -1);
    prevStartDate = addDaysToDateString(prevEndDate, -6);
  } else if (key === '30d') {
    label = 'Últimos 30 dias';
    startDate = addDaysToDateString(today, -29);
    endDate = today;
    prevEndDate = addDaysToDateString(startDate, -1);
    prevStartDate = addDaysToDateString(prevEndDate, -29);
  } else if (key === 'mes_atual') {
    label = 'Mês atual';
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    startDate = `${ym}-01`;
    endDate = today;

    const prevMonthDate = new Date(Date.UTC(year, month - 2, 1, 12, 0, 0));
    const py = prevMonthDate.getUTCFullYear();
    const pm = prevMonthDate.getUTCMonth() + 1;
    const pym = `${py}-${String(pm).padStart(2, '0')}`;
    const prevLastDay = getLastDayOfMonth(py, pm);
    prevStartDate = `${pym}-01`;
    prevEndDate = `${pym}-${String(prevLastDay).padStart(2, '0')}`;
  } else {
    label = 'Mês anterior';
    const prevMonthDate = new Date(Date.UTC(year, month - 2, 1, 12, 0, 0));
    const py = prevMonthDate.getUTCFullYear();
    const pm = prevMonthDate.getUTCMonth() + 1;
    const pym = `${py}-${String(pm).padStart(2, '0')}`;
    const prevLastDay = getLastDayOfMonth(py, pm);
    startDate = `${pym}-01`;
    endDate = `${pym}-${String(prevLastDay).padStart(2, '0')}`;

    const twoMonthsAgoDate = new Date(Date.UTC(year, month - 3, 1, 12, 0, 0));
    const p2y = twoMonthsAgoDate.getUTCFullYear();
    const p2m = twoMonthsAgoDate.getUTCMonth() + 1;
    const p2ym = `${p2y}-${String(p2m).padStart(2, '0')}`;
    const p2LastDay = getLastDayOfMonth(p2y, p2m);
    prevStartDate = `${p2ym}-01`;
    prevEndDate = `${p2ym}-${String(p2LastDay).padStart(2, '0')}`;
  }

  return {
    key,
    label,
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00-03:00`,
    endIso: `${endDate}T23:59:59.999-03:00`,
    prevStartDate,
    prevEndDate,
    prevStartIso: `${prevStartDate}T00:00:00-03:00`,
    prevEndIso: `${prevEndDate}T23:59:59.999-03:00`,
    days: daysBetweenInclusive(startDate, endDate),
  };
}

/**
 * Generates an array of YYYY-MM-DD strings starting at `startDate` for `count` days.
 */
export function buildDateStrip(startDate: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(addDaysToDateString(startDate, i));
  }
  return result;
}

/**
 * Returns the last N months (oldest -> newest) anchored in America/Sao_Paulo.
 */
export function getLastNMonthsSaoPaulo(
  n: number,
  referenceDate: Date = new Date()
): Array<{ year: number; month: number; key: string; label: string; startIso: string; endIso: string }> {
  const today = toSaoPauloDateString(referenceDate);
  const [curYear, curMonth] = today.split('-').map(Number);
  const months: Array<{ year: number; month: number; key: string; label: string; startIso: string; endIso: string }> = [];

  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(curYear, curMonth - 1 - i, 1, 12, 0, 0));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const lastDay = getLastDayOfMonth(y, m);
    const shortMonth = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'UTC',
      month: 'short',
    })
      .format(d)
      .replace('.', '');
    const label = shortMonth.charAt(0).toUpperCase() + shortMonth.slice(1);

    months.push({
      year: y,
      month: m,
      key: ym,
      label,
      startIso: `${ym}-01T00:00:00-03:00`,
      endIso: `${ym}-${String(lastDay).padStart(2, '0')}T23:59:59.999-03:00`,
    });
  }

  return months;
}
