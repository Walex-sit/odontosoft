'use server';

/**
 * app/actions/dashboard-kpis.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Server Actions para os 4 KPIs do Dashboard do Administrador da Clínica.
 *
 * Segurança:
 *  ✅ Usa requireActiveClinic() — valida sessão + clínica ativa antes de qualquer query.
 *  ✅ Valida o papel (role) antes de consultar ou retornar dados sensíveis.
 *  ✅ RLS ativo via createServerClient() — sem service_role.
 *  ✅ Sem dados fixos/mock. Estados vazios retornam null, nunca 0 falso.
 *
 * Fórmulas:
 *  - Receita do mês: reutiliza `fetchReceitaRealizadaPeriodo` do módulo Financeiro
 *    com limites do mês em `America/Sao_Paulo` (`receitas` pagas + `procedimentos_realizados`).
 *  - A receber: TODAS as receitas financeiras pendentes até hoje (não filtra pelo mês),
 *    excluindo `status = null` e `'ativo'` (prescrições), com divisão deste mês / meses anteriores.
 *  - Comparecimento: usa `AGENDA_STATUS` exato da Agenda; passado (< hoje em SP), exclui
 *    `cancelado` e futuras; `"confirmado"` NÃO conta como atendido; sem base → null.
 *  - Pacientes novos: por `created_at` no mês selecionado em `America/Sao_Paulo`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { requireActiveClinic } from '@/app/lib/auth-guards';
import type { UserRole } from '@/app/lib/database.types';
import { AGENDA_STATUS } from '@/app/lib/agenda-status';
import {
  getTodaySaoPaulo,
  getMonthBoundsSaoPaulo,
} from '@/app/lib/date-sao-paulo';
import { STATUS_RECEITA_PENDENTE_FINANCEIRO } from '@/app/lib/financeiro-utils';
import { fetchReceitaRealizadaPeriodo } from '@/app/lib/financeiro-server';
import {
  calcVariacao,
  aggregateAReceber,
  aggregateComparecimento,
} from '@/app/lib/dashboard-kpis-utils';

// ─── Tipos Públicos ─────────────────────────────────────────────────────────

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

// ─── Helpers de acesso ───────────────────────────────────────────────────────

const ROLES_FINANCEIRO: UserRole[] = ['admin', 'admin_clinica', 'financeiro', 'super_admin'];
const ROLES_AGENDA: UserRole[] = ['admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin'];
const ROLES_PACIENTES: UserRole[] = ['admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin'];

function hasRole(role: UserRole, allowed: UserRole[]): boolean {
  return allowed.includes(role);
}

// ─── Action Principal ────────────────────────────────────────────────────────

/**
 * Busca os 4 KPIs do dashboard em paralelo.
 * @param ano  Ano do período (padrão: ano atual em America/Sao_Paulo)
 * @param mes  Mês 0-indexed do período (padrão: mês atual em America/Sao_Paulo)
 */
export async function fetchDashboardKpis(
  ano?: number,
  mes?: number,
): Promise<DashboardKpisResult> {
  try {
    const ctx = await requireActiveClinic();
    const { supabase, profile } = ctx;
    const role = profile.role as UserRole;

    const { todayDate, endOfTodayISO, year: todayYear, monthIndex: todayMonth } =
      getTodaySaoPaulo();
    const targetYear = ano ?? todayYear;
    const targetMonth = mes !== undefined ? mes : todayMonth; // 0–11

    const currentBounds = getMonthBoundsSaoPaulo(targetYear, targetMonth);
    const prevBounds = getMonthBoundsSaoPaulo(targetYear, targetMonth - 1);

    const result: DashboardKpisResult = { success: true };

    // ── KPI 1 & 2: Receita e A Receber (somente papéis financeiros) ──────────
    if (hasRole(role, ROLES_FINANCEIRO)) {
      const [recMesRes, recPrevRes, aReceberRes] = await Promise.all([
        fetchReceitaRealizadaPeriodo(supabase, currentBounds.startISO, currentBounds.endISO),
        fetchReceitaRealizadaPeriodo(supabase, prevBounds.startISO, prevBounds.endISO),
        supabase
          .from('receitas')
          .select('valor, status, created_at')
          .in('status', [...STATUS_RECEITA_PENDENTE_FINANCEIRO])
          .gt('valor', 0)
          .lte('created_at', endOfTodayISO),
      ]);

      result.receitaMes = {
        receitaMes: recMesRes.total,
        receitaMesAnterior: recPrevRes.total,
        variacaoPercent: calcVariacao(recMesRes.total, recPrevRes.total),
      };

      result.aReceber = aggregateAReceber(
        aReceberRes.data ?? [],
        currentBounds.startISO,
        currentBounds.endISO,
      );
    }

    // ── KPI 3: Comparecimento (papéis com acesso à agenda) ───────────────────
    if (hasRole(role, ROLES_AGENDA)) {
      // Consultas com data_consulta no período E no passado (< todayDate em SP)
      // Excluindo AGENDA_STATUS.CANCELADO e futuras
      const { data: agendaData } = await supabase
        .from('agendamentos')
        .select('status, data_consulta')
        .gte('data_consulta', currentBounds.startDate)
        .lte('data_consulta', currentBounds.endDate)
        .lt('data_consulta', todayDate)
        .neq('status', AGENDA_STATUS.CANCELADO);

      result.comparecimento = aggregateComparecimento(agendaData ?? [], todayDate);
    }

    // ── KPI 4: Pacientes Novos (papéis com acesso a pacientes) ───────────────
    if (hasRole(role, ROLES_PACIENTES)) {
      const [novosRes, novosPrevRes] = await Promise.all([
        supabase
          .from('pacientes')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', currentBounds.startISO)
          .lte('created_at', currentBounds.endISO),

        supabase
          .from('pacientes')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', prevBounds.startISO)
          .lte('created_at', prevBounds.endISO),
      ]);

      const pacientesNovos = novosRes.count ?? 0;
      const pacientesNovosAnterior = novosPrevRes.count ?? 0;

      result.pacientesNovos = {
        pacientesNovos,
        pacientesNovosAnterior,
        variacaoPercent: calcVariacao(pacientesNovos, pacientesNovosAnterior),
      };
    }

    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[dashboard-kpis] fetchDashboardKpis:', msg);
    return { success: false, error: msg };
  }
}
