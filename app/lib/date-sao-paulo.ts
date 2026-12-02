export const SAO_PAULO_TZ = 'America/Sao_Paulo';
export const SAO_PAULO_TIMEZONE = SAO_PAULO_TZ;

const pad2 = (n: number) => String(n).padStart(2, '0');

export function saoPauloWallTimeToISO(
  year: number,
  month1to12: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number
): string {
  const utcGuess = Date.UTC(year, month1to12 - 1, day, hour + 3, minute, second, ms);

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcGuess));

  const map = Object.fromEntries(
    parts.filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)])
  );
  const actualLocalMs = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour,
    map.minute,
    map.second,
    ms
  );
  const desiredLocalMs = Date.UTC(year, month1to12 - 1, day, hour, minute, second, ms);
  const diff = desiredLocalMs - actualLocalMs;

  return new Date(utcGuess + diff).toISOString();
}

export function getTodaySaoPaulo(now: Date = new Date()): {
  todayDate: string;
  endOfTodayISO: string;
  year: number;
  monthIndex: number;
} {
  const todayDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
  }).format(now);

  const [year, month1to12, day] = todayDate.split('-').map(Number);
  return {
    todayDate,
    endOfTodayISO: saoPauloWallTimeToISO(year, month1to12, day, 23, 59, 59, 999),
    year,
    monthIndex: month1to12 - 1,
  };
}

export function getMonthBoundsSaoPaulo(ano: number, mesIndex: number): {
  startISO: string;
  endISO: string;
  startDate: string;
  endDate: string;
  yearMonth: string;
} {
  const normDate = new Date(Date.UTC(ano, mesIndex, 1));
  const normYear = normDate.getUTCFullYear();
  const normMonth1to12 = normDate.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(normYear, normMonth1to12, 0)).getUTCDate();

  return {
    startISO: saoPauloWallTimeToISO(normYear, normMonth1to12, 1, 0, 0, 0, 0),
    endISO: saoPauloWallTimeToISO(normYear, normMonth1to12, lastDay, 23, 59, 59, 999),
    startDate: `${normYear}-${pad2(normMonth1to12)}-01`,
    endDate: `${normYear}-${pad2(normMonth1to12)}-${pad2(lastDay)}`,
    yearMonth: `${normYear}-${pad2(normMonth1to12)}`,
  };
}

export function getDateRangeBoundsSaoPaulo(inicioDate: string, fimDate: string): {
  startISO: string;
  endISO: string;
} {
  const [y1, m1, d1] = inicioDate.split('-').map(Number);
  const [y2, m2, d2] = fimDate.split('-').map(Number);
  return {
    startISO: saoPauloWallTimeToISO(y1, m1, d1, 0, 0, 0, 0),
    endISO: saoPauloWallTimeToISO(y2, m2, d2, 23, 59, 59, 999),
  };
}

export function getSaoPauloYearMonth(timestampISO: string | null | undefined): string | null {
  if (!timestampISO) return null;
  const dt = new Date(timestampISO);
  if (Number.isNaN(dt.getTime())) return null;
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
  }).format(dt);
  return formatted.slice(0, 7);
}

export function getSaoPauloDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
  }).format(dt);
}

export type DashboardPeriodKey = '7d' | '30d' | 'mes_atual' | 'mes_anterior';

export interface DateRangeSaoPaulo {
  key: DashboardPeriodKey;
  label: string;
  startDate: string;
  endDate: string;
  startIso: string;
  endIso: string;
  prevStartDate: string;
  prevEndDate: string;
  prevStartIso: string;
  prevEndIso: string;
  days: number;
}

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

export function formatSaoPauloTime(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatSaoPauloHeaderDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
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
    const ym = `${year}-${pad2(month)}`;
    startDate = `${ym}-01`;
    endDate = today;

    const prevMonthDate = new Date(Date.UTC(year, month - 2, 1, 12, 0, 0));
    const py = prevMonthDate.getUTCFullYear();
    const pm = prevMonthDate.getUTCMonth() + 1;
    const pym = `${py}-${pad2(pm)}`;
    const prevLastDay = getLastDayOfMonth(py, pm);
    prevStartDate = `${pym}-01`;
    prevEndDate = `${pym}-${pad2(prevLastDay)}`;
  } else {
    label = 'Mês anterior';
    const prevMonthDate = new Date(Date.UTC(year, month - 2, 1, 12, 0, 0));
    const py = prevMonthDate.getUTCFullYear();
    const pm = prevMonthDate.getUTCMonth() + 1;
    const pym = `${py}-${pad2(pm)}`;
    const prevLastDay = getLastDayOfMonth(py, pm);
    startDate = `${pym}-01`;
    endDate = `${pym}-${pad2(prevLastDay)}`;

    const twoMonthsAgoDate = new Date(Date.UTC(year, month - 3, 1, 12, 0, 0));
    const p2y = twoMonthsAgoDate.getUTCFullYear();
    const p2m = twoMonthsAgoDate.getUTCMonth() + 1;
    const p2ym = `${p2y}-${pad2(p2m)}`;
    const p2LastDay = getLastDayOfMonth(p2y, p2m);
    prevStartDate = `${p2ym}-01`;
    prevEndDate = `${p2ym}-${pad2(p2LastDay)}`;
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

export function buildDateStrip(startDate: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(addDaysToDateString(startDate, i));
  }
  return result;
}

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
    const ym = `${y}-${pad2(m)}`;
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
      endIso: `${ym}-${pad2(lastDay)}T23:59:59.999-03:00`,
    });
  }

  return months;
}
