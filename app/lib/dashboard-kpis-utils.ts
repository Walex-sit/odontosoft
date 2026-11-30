/**
 * app/lib/dashboard-kpis-utils.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Funções puras de cálculo e agregação dos 4 KPIs do Dashboard (Bloco C/D).
 * Separadas da Server Action ('use server') para respeitar a exigência do
 * Next.js de que arquivos 'use server' exportem apenas funções assíncronas,
 * e para permitir testes unitários puros sem dependência do Supabase.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { AGENDA_STATUS } from '@/app/lib/agenda-status';
import {
  isReceitaPendenteFinanceira,
  type ReceitaValorRow,
} from '@/app/lib/financeiro-utils';

export interface KpiReceitaMes {
  receitaMes: number;
  receitaMesAnterior: number;
  /** null quando anterior = 0 (evita divisão por zero) */
  variacaoPercent: number | null;
}

export interface KpiAReceber {
  aReceber: number;
  count: number;
  desteMes: number;
  mesesAnteriores: number;
}

export interface KpiComparecimento {
  /** null quando não há base (atendidos + faltas = 0) — NUNCA mostrar 0% */
  percentual: number | null;
  atendidos: number;
  faltas: number;
}

export interface KpiPacientesNovos {
  pacientesNovos: number;
  pacientesNovosAnterior: number;
  /** null quando anterior = 0 */
  variacaoPercent: number | null;
}

export interface DashboardKpisResult {
  success: boolean;
  error?: string;
  /** Visível apenas para admin, admin_clinica, financeiro, super_admin */
  receitaMes?: KpiReceitaMes;
  /** Visível apenas para admin, admin_clinica, financeiro, super_admin */
  aReceber?: KpiAReceber;
  /** Visível para papéis com acesso à agenda */
  comparecimento?: KpiComparecimento;
  /** Visível para papéis com acesso a pacientes */
  pacientesNovos?: KpiPacientesNovos;
}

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

export interface AReceberSummary {
  aReceber: number;
  count: number;
  desteMes: number;
  mesesAnteriores: number;
}

/**
 * Agrega todas as receitas pendentes financeiras até hoje (`status` explícito em
 * `STATUS_RECEITA_PENDENTE_FINANCEIRO` e `valor > 0`).
 * Registros com `status = null` ou `status = 'ativo'` (prescrições) são ignorados.
 * Separa o total entre `desteMes` (no mês de referência) e `mesesAnteriores` (< mês).
 */
export function aggregateAReceber(
  rows: ReceitaValorRow[],
  monthStartISO: string,
  monthEndISO: string,
): AReceberSummary {
  let aReceber = 0;
  let count = 0;
  let desteMes = 0;
  let mesesAnteriores = 0;

  const monthStartMs = Date.parse(monthStartISO);
  const monthEndMs = Date.parse(monthEndISO);

  for (const row of rows) {
    if (!isReceitaPendenteFinanceira(row.status, row.valor)) {
      continue;
    }

    const valor = Number(row.valor) || 0;
    aReceber += valor;
    count += 1;

    if (row.created_at) {
      const createdMs = Date.parse(row.created_at);
      if (!Number.isNaN(createdMs)) {
        if (createdMs >= monthStartMs && createdMs <= monthEndMs) {
          desteMes += valor;
        } else if (createdMs < monthStartMs) {
          mesesAnteriores += valor;
        }
      }
    }
  }

  return { aReceber, count, desteMes, mesesAnteriores };
}

export interface AgendamentoRowInput {
  status: string | null;
  data_consulta: string;
}

/**
 * Calcula o comparecimento do período usando exatamente os status gravados
 * pela Agenda (`AGENDA_STATUS`).
 * Regras:
 *  - Apenas consultas com `data_consulta` estritamente anterior a `todayISO` (passadas)
 *  - Exclui `AGENDA_STATUS.CANCELADO` e futuras (`>= todayISO`)
 *  - `AGENDA_STATUS.CONFIRMADO`, `AGENDADO` e `ESPERA` NÃO contam como atendido nem falta
 *  - A Agenda não grava status de falta hoje, portanto `faltas = 0` até existir na Agenda
 *  - Sem base (`atendidos + faltas === 0`) → `percentual: null`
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
  const faltas = 0;

  for (const row of rows) {
    if (!row.data_consulta || row.data_consulta >= todayISO) {
      continue;
    }

    const status = (row.status ?? '').trim().toLowerCase();
    if (status === AGENDA_STATUS.CANCELADO) {
      continue;
    }

    if (status === AGENDA_STATUS.ATENDIDO) {
      atendidos += 1;
    }
  }

  return {
    percentual: calcComparecimento(atendidos, faltas),
    atendidos,
    faltas,
  };
}
