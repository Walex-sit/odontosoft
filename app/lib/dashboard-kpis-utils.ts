/**
 * app/lib/dashboard-kpis-utils.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Funções puras de cálculo e agregação dos 4 KPIs do Dashboard (Bloco C).
 * Separadas da Server Action ('use server') para respeitar a exigência do
 * Next.js de que arquivos 'use server' exportem apenas funções assíncronas,
 * e para permitir testes unitários puros sem dependência do Supabase.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const STATUS_RECEITA_PAGA = ['pago', 'recebido', 'concluido'] as const;
export const STATUS_RECEITA_CANCELADA = ['cancelado', 'cancelada'] as const;

export const STATUS_AGENDA_ATENDIDO = ['atendido', 'realizado', 'concluido'] as const;
export const STATUS_AGENDA_FALTA = ['faltou', 'nao_compareceu', 'ausente'] as const;
export const STATUS_AGENDA_CANCELADA = ['cancelado', 'cancelada'] as const;

/**
 * Calcula variação percentual arredondada entre período atual e anterior.
 * Retorna `null` quando `anterior === 0` (sem base de comparação / evita divisão por zero).
 */
export function calcVariacao(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

/**
 * Calcula a taxa de comparecimento: atendidos ÷ (atendidos + faltas).
 * "confirmado" NÃO conta como atendido.
 * Retorna `null` quando `atendidos + faltas === 0` (sem base — NUNCA 0%).
 */
export function calcComparecimento(atendidos: number, faltas: number): number | null {
  const base = atendidos + faltas;
  if (base === 0) return null;
  return Math.round((atendidos / base) * 100);
}

export interface ReceitaRowInput {
  valor: number | string | null;
  status: string | null;
}

/**
 * Agrega receitas pagas e receitas pendentes (excluindo canceladas).
 * Trata `status === null` como pendente (consistente com `app/actions/financeiro.ts`).
 */
export function aggregateReceitas(rows: ReceitaRowInput[]): {
  totalPago: number;
  totalPendente: number;
  countPendente: number;
} {
  let totalPago = 0;
  let totalPendente = 0;
  let countPendente = 0;

  for (const row of rows) {
    const status = (row.status ?? 'pendente').trim().toLowerCase();
    const valor = Number(row.valor) || 0;

    if ((STATUS_RECEITA_CANCELADA as readonly string[]).includes(status)) {
      continue;
    }

    if ((STATUS_RECEITA_PAGA as readonly string[]).includes(status)) {
      totalPago += valor;
    } else {
      totalPendente += valor;
      countPendente += 1;
    }
  }

  return { totalPago, totalPendente, countPendente };
}

export interface AgendamentoRowInput {
  status: string | null;
  data_consulta: string;
}

/**
 * Calcula o comparecimento do período a partir das linhas de `agendamentos`.
 * Regras:
 *  - Apenas consultas com `data_consulta` estritamente anterior a `todayISO` (passadas)
 *  - Exclui canceladas (`cancelado`, `cancelada`) e futuras (`>= todayISO`)
 *  - "confirmado", "agendado", "espera" NÃO contam como atendido nem como falta
 *  - Sem base (atendidos + faltas === 0) → `percentual: null`
 */
export function aggregateComparecimento(
  rows: AgendamentoRowInput[],
  todayISO: string,
): {
  percentual: number | null;
  atendidos: number;
  faltas: number;
} {
  let atendidos = 0;
  let faltas = 0;

  for (const row of rows) {
    if (!row.data_consulta || row.data_consulta >= todayISO) {
      continue;
    }

    const status = (row.status ?? '').trim().toLowerCase();
    if ((STATUS_AGENDA_CANCELADA as readonly string[]).includes(status)) {
      continue;
    }

    if ((STATUS_AGENDA_ATENDIDO as readonly string[]).includes(status)) {
      atendidos += 1;
    } else if ((STATUS_AGENDA_FALTA as readonly string[]).includes(status)) {
      faltas += 1;
    }
  }

  return {
    percentual: calcComparecimento(atendidos, faltas),
    atendidos,
    faltas,
  };
}
