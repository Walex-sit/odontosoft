/**
 * app/lib/date-sao-paulo.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Helpers puros de data e janela mensal no fuso horário `America/Sao_Paulo`.
 * Garante que lançamentos próximos à meia-noite (ex.: 22:00 BRT do último dia
 * do mês, já dia seguinte em UTC) permaneçam no mês correto de Brasília.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const SAO_PAULO_TZ = 'America/Sao_Paulo';

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Converte data/hora de parede em `America/Sao_Paulo` para ISO UTC (`...Z`).
 */
export function saoPauloWallTimeToISO(
  year: number,
  month1to12: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
): string {
  // Chute inicial usando offset padrão BRT (-03:00 → UTC = local + 3h)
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
    parts.filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]),
  );
  const actualLocalMs = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour,
    map.minute,
    map.second,
    ms,
  );
  const desiredLocalMs = Date.UTC(year, month1to12 - 1, day, hour, minute, second, ms);
  const diff = desiredLocalMs - actualLocalMs;

  return new Date(utcGuess + diff).toISOString();
}

/**
 * Retorna a data de hoje (`YYYY-MM-DD`) e fim do dia ISO em `America/Sao_Paulo`.
 */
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

/**
 * Retorna os limites exatos do mês (`mesIndex` 0–11) em `America/Sao_Paulo`.
 */
export function getMonthBoundsSaoPaulo(ano: number, mesIndex: number): {
  startISO: string;
  endISO: string;
  startDate: string;
  endDate: string;
  yearMonth: string;
} {
  // Normaliza mesIndex negativos ou >= 12 (ex.: mesIndex = -1 → dezembro do ano anterior)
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

/**
 * Converte um intervalo `YYYY-MM-DD`..`YYYY-MM-DD` para limites ISO em `America/Sao_Paulo`.
 */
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

/**
 * Extrai `'YYYY-MM'` de um timestamp ISO no fuso `America/Sao_Paulo`.
 */
export function getSaoPauloYearMonth(timestampISO: string | null | undefined): string | null {
  if (!timestampISO) return null;
  const dt = new Date(timestampISO);
  if (Number.isNaN(dt.getTime())) return null;
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
  }).format(dt);
  // en-CA com year+month retorna YYYY-MM
  return formatted.slice(0, 7);
}

/**
 * Extrai `'YYYY-MM-DD'` de uma string DATE ou timestamp ISO em `America/Sao_Paulo`.
 */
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

export type DashboardPeriodKey = 'today' | '7d' | '30d' | '90d' | 'month' | 'mes_atual' | 'mes_anterior';

export function formatSaoPauloHeaderDate(date: Date | string = new Date()): string {
  const dt = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TZ,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatSaoPauloTime(date: Date | string = new Date()): string {
  const dt = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(dt);
}

export function toSaoPauloDateString(date: Date | string = new Date()): string {
  const dt = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
  }).format(dt);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = pad2(utc.getUTCMonth() + 1);
  const d = pad2(utc.getUTCDate());
  return `${y}-${m}-${d}`;
}

export function buildDateStrip(startDateStr: string, length: number): string[] {
  return Array.from({ length }, (_, idx) => addDaysToDateString(startDateStr, idx));
}

export function getSaoPauloHour(date: Date | string = new Date()): number {
  const dt = typeof date === 'string' ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SAO_PAULO_TZ,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(dt);
  const hourPart = parts.find((p) => p.type === 'hour');
  return hourPart ? Number(hourPart.value) : 0;
}

export interface PeriodRangeSaoPaulo {
  startDate: string;
  endDate: string;
  startIso: string;
  endIso: string;
  previousStartDate: string;
  previousEndDate: string;
  previousStartIso: string;
  previousEndIso: string;
  days: number;
}

export function getPeriodRangeSaoPaulo(
  period: DashboardPeriodKey,
  now: Date = new Date(),
): PeriodRangeSaoPaulo {
  const endDate = toSaoPauloDateString(now);
  let startDate = endDate;
  let days = 1;

  if (period === 'today') {
    days = 1;
    startDate = endDate;
  } else if (period === '7d') {
    days = 7;
    startDate = addDaysToDateString(endDate, -6);
  } else if (period === '30d') {
    days = 30;
    startDate = addDaysToDateString(endDate, -29);
  } else if (period === '90d') {
    days = 90;
    startDate = addDaysToDateString(endDate, -89);
  } else if (period === 'month' || period === 'mes_atual') {
    const [y, m, d] = endDate.split('-').map(Number);
    startDate = `${y}-${pad2(m)}-01`;
    days = d;
  } else if (period === 'mes_anterior') {
    const [y, m] = endDate.split('-').map(Number);
    const bounds = getMonthBoundsSaoPaulo(y, m - 2);
    startDate = bounds.startDate;
    const prevEndDate = bounds.endDate;
    const prevLastDay = Number(prevEndDate.split('-')[2]);
    days = prevLastDay;
    const prevBounds = getMonthBoundsSaoPaulo(y, m - 3);
    const currentBounds = getDateRangeBoundsSaoPaulo(startDate, prevEndDate);
    const previousBounds = getDateRangeBoundsSaoPaulo(prevBounds.startDate, prevBounds.endDate);
    return {
      startDate,
      endDate: prevEndDate,
      startIso: currentBounds.startISO,
      endIso: currentBounds.endISO,
      previousStartDate: prevBounds.startDate,
      previousEndDate: prevBounds.endDate,
      previousStartIso: previousBounds.startISO,
      previousEndIso: previousBounds.endISO,
      days,
    };
  }

  const previousEndDate = addDaysToDateString(startDate, -1);
  const previousStartDate = addDaysToDateString(previousEndDate, -(days - 1));

  const currentBounds = getDateRangeBoundsSaoPaulo(startDate, endDate);
  const previousBounds = getDateRangeBoundsSaoPaulo(previousStartDate, previousEndDate);

  return {
    startDate,
    endDate,
    startIso: currentBounds.startISO,
    endIso: currentBounds.endISO,
    previousStartDate,
    previousEndDate,
    previousStartIso: previousBounds.startISO,
    previousEndIso: previousBounds.endISO,
    days,
  };
}
