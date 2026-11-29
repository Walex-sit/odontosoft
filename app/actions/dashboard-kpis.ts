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
 *  - Receita: por created_at (data de lançamento), status pago/recebido/concluido.
 *  - A receber: receitas pendentes do período (não soma cobrancas — misturadas c/ orçamentos).
 *  - Comparecimento: atendidos ÷ (atendidos + faltas), passado, excl. canceladas.
 *    "confirmado" NÃO conta como atendido. Sem base → null (nunca 0%).
 *  - Pacientes novos: por created_at no período.
 *
 * Papéis com acesso por KPI:
 *  - financeiro: receitaMes, aReceber (não vê agenda nem equipe/pacientes)
 *  - admin, admin_clinica, super_admin: todos os 4 KPIs
 *  - dentista, recepcao: apenas comparecimento e pacientesNovos
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { requireActiveClinic } from '@/app/lib/auth-guards';
import type { UserRole } from '@/app/lib/database.types';
import {
  calcVariacao,
  aggregateReceitas,
  aggregateComparecimento,
  STATUS_RECEITA_PAGA,
  STATUS_AGENDA_CANCELADA,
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
 * @param ano  Ano do período (padrão: ano atual)
 * @param mes  Mês 0-indexed do período (padrão: mês atual)
 */
export async function fetchDashboardKpis(
  ano?: number,
  mes?: number,
): Promise<DashboardKpisResult> {
  try {
    const ctx = await requireActiveClinic();
    const { supabase, profile } = ctx;
    const role = profile.role as UserRole;

    const now = new Date();
    const todayISO = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
    }).format(now);

    const [todayYear, todayMonth] = todayISO.split('-').map(Number);
    const targetYear = ano ?? todayYear;
    const targetMonth = mes !== undefined ? mes : todayMonth - 1; // 0–11

    // Limites ISO (created_at) do período selecionado e do anterior
    const startOfPeriod = new Date(targetYear, targetMonth, 1).toISOString();
    const endOfPeriod   = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999).toISOString();

    const startOfPrev = new Date(targetYear, targetMonth - 1, 1).toISOString();
    const endOfPrev   = new Date(targetYear, targetMonth, 0, 23, 59, 59, 999).toISOString();

    // Limites YYYY-MM-DD (data_consulta) sem desvio de fuso
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const lastDayOfPeriod = new Date(targetYear, targetMonth + 1, 0).getDate();
    const periodStartDate = `${targetYear}-${pad2(targetMonth + 1)}-01`;
    const periodEndDate = `${targetYear}-${pad2(targetMonth + 1)}-${pad2(lastDayOfPeriod)}`;

    const result: DashboardKpisResult = { success: true };

    // ── KPI 1 & 2: Receita e A Receber (somente papéis financeiros) ──────────
    if (hasRole(role, ROLES_FINANCEIRO)) {
      const [receitasRes, receitasPrevRes] = await Promise.all([
        supabase
          .from('receitas')
          .select('valor, status')
          .gte('created_at', startOfPeriod)
          .lte('created_at', endOfPeriod),

        supabase
          .from('receitas')
          .select('valor, status')
          .gte('created_at', startOfPrev)
          .lte('created_at', endOfPrev),
      ]);

      const { totalPago: receitaMes, totalPendente: aReceber, countPendente } =
        aggregateReceitas(receitasRes.data ?? []);

      const receitaMesAnterior = (receitasPrevRes.data ?? [])
        .filter((r: { status: string | null }) =>
          (STATUS_RECEITA_PAGA as readonly string[]).includes((r.status ?? '').trim().toLowerCase()),
        )
        .reduce((acc: number, r: { valor: number | string | null }) => acc + (Number(r.valor) || 0), 0);

      result.receitaMes = {
        receitaMes,
        receitaMesAnterior,
        variacaoPercent: calcVariacao(receitaMes, receitaMesAnterior),
      };

      result.aReceber = {
        aReceber,
        count: countPendente,
      };
    }

    // ── KPI 3: Comparecimento (papéis com acesso à agenda) ───────────────────
    if (hasRole(role, ROLES_AGENDA)) {
      // Consultas com data_consulta no período E no passado (< todayISO)
      // Excluindo canceladas e futuras
      const { data: agendaData } = await supabase
        .from('agendamentos')
        .select('status, data_consulta')
        .gte('data_consulta', periodStartDate)
        .lte('data_consulta', periodEndDate)
        .lt('data_consulta', todayISO)
        .not('status', 'in', `(${STATUS_AGENDA_CANCELADA.join(',')})`);

      result.comparecimento = aggregateComparecimento(agendaData ?? [], todayISO);
    }

    // ── KPI 4: Pacientes Novos (papéis com acesso a pacientes) ───────────────
    if (hasRole(role, ROLES_PACIENTES)) {
      const [novosRes, novosPrevRes] = await Promise.all([
        supabase
          .from('pacientes')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', startOfPeriod)
          .lte('created_at', endOfPeriod),

        supabase
          .from('pacientes')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', startOfPrev)
          .lte('created_at', endOfPrev),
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
