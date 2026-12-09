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
import { fetchReceitaRecebidaPeriodo } from '@/app/lib/financeiro-server';
import {
  calcVariacao,
  aggregateAReceber,
  aggregateComparecimento,
  type KpiReceitaMes,
  type KpiAReceber,
  type KpiComparecimento,
  type KpiPacientesNovos,
  type DashboardKpisResult,
} from '@/app/lib/dashboard-kpis-utils';

// ─── Permissões por Papel ───────────────────────────────────────────────────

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
        fetchReceitaRecebidaPeriodo(supabase, currentBounds.startISO, currentBounds.endISO),
        fetchReceitaRecebidaPeriodo(supabase, prevBounds.startISO, prevBounds.endISO),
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


// --- Modular Dashboard KPIs ---


import {
  canViewClinicalWidgets,
  canViewFinancialWidgets,
  requireDashboardClinic,
  selectWithClinicScope,
} from '@/app/lib/dashboard-server-helpers';
import type {
  DashboardDaySummary,
  DashboardKpisResponse,
} from '@/app/lib/dashboard-types';
import {
  calcularReceitaPendente,
  calcularReceitaRecebida,
  calcularTaxaComparecimento,
  calcularVariacaoPercentual,
} from '@/app/lib/dashboard-utils';
import {
  getPeriodRangeSaoPaulo,
  toSaoPauloDateString,
  type DashboardPeriodKey,
} from '@/app/lib/date-sao-paulo';
import { normalizeAgendaStatus } from '@/app/lib/agenda-status';

interface ReceitaRow {
  valor: number | string | null;
  status: string | null;
  created_at: string | null;
}

interface AgendamentoRow {
  status: string | null;
  data_consulta: string | null;
  dentista_id?: string | null;
}

interface PacienteIdRow {
  id: string;
}

interface ProcedimentoRealizadoIdRow {
  id: string;
}

interface ProntuarioRow {
  id: string;
  status: string | null;
}

export async function fetchModularDashboardKpis(
  periodKey: DashboardPeriodKey = '30d'
): Promise<{ success: boolean; data?: DashboardKpisResponse; error?: string }> {
  try {
    const context = await requireDashboardClinic();
    const range = getPeriodRangeSaoPaulo(periodKey);
    const todayStr = toSaoPauloDateString();

    const showFinancial = canViewFinancialWidgets(context.role);
    const showClinical = canViewClinicalWidgets(context.role);

    const [
      receitasCurRes,
      receitasPrevRes,
      receitasPendentesRes,
      agendaHojeRes,
      agendaCurRes,
      agendaPrevRes,
      pacientesCurRes,
      pacientesPrevRes,
      procsCurRes,
      procsPrevRes,
      prontuariosCurRes,
      prontuariosPrevRes,
    ] = await Promise.all([
      showFinancial
        ? selectWithClinicScope<ReceitaRow>(
            'receitas',
            'valor, status, created_at',
            context.clinicaId,
            (q) => q.gte('created_at', range.startIso).lte('created_at', range.endIso)
          )
        : Promise.resolve({ data: [] as ReceitaRow[], error: null }),
      showFinancial
        ? selectWithClinicScope<ReceitaRow>(
            'receitas',
            'valor, status, created_at',
            context.clinicaId,
            (q) => q.gte('created_at', range.previousStartIso).lte('created_at', range.previousEndIso)
          )
        : Promise.resolve({ data: [] as ReceitaRow[], error: null }),
      showFinancial
        ? selectWithClinicScope<ReceitaRow>(
            'receitas',
            'valor, status, created_at',
            context.clinicaId,
            (q) => q.lte('created_at', `${todayStr}T23:59:59.999-03:00`)
          )
        : Promise.resolve({ data: [] as ReceitaRow[], error: null }),
      showClinical
        ? selectWithClinicScope<AgendamentoRow>(
            'agendamentos',
            'status, data_consulta, dentista_id',
            context.clinicaId,
            (q) => {
              let query = q.eq('data_consulta', todayStr);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as AgendamentoRow[], error: null }),
      showClinical
        ? selectWithClinicScope<AgendamentoRow>(
            'agendamentos',
            'status, data_consulta, dentista_id',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_consulta', range.startDate)
                .lte('data_consulta', range.endDate);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as AgendamentoRow[], error: null }),
      showClinical
        ? selectWithClinicScope<AgendamentoRow>(
            'agendamentos',
            'status, data_consulta, dentista_id',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_consulta', range.previousStartDate)
                .lte('data_consulta', range.previousEndDate);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as AgendamentoRow[], error: null }),
      showClinical && context.role !== 'dentista'
        ? selectWithClinicScope<PacienteIdRow>(
            'pacientes',
            'id',
            context.clinicaId,
            (q) => q.gte('created_at', range.startIso).lte('created_at', range.endIso)
          )
        : Promise.resolve({ data: [] as PacienteIdRow[], error: null }),
      showClinical && context.role !== 'dentista'
        ? selectWithClinicScope<PacienteIdRow>(
            'pacientes',
            'id',
            context.clinicaId,
            (q) => q.gte('created_at', range.previousStartIso).lte('created_at', range.previousEndIso)
          )
        : Promise.resolve({ data: [] as PacienteIdRow[], error: null }),
      showClinical
        ? selectWithClinicScope<ProcedimentoRealizadoIdRow>(
            'procedimentos_realizados',
            'id',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_realizacao', range.startIso)
                .lte('data_realizacao', range.endIso);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as ProcedimentoRealizadoIdRow[], error: null }),
      showClinical
        ? selectWithClinicScope<ProcedimentoRealizadoIdRow>(
            'procedimentos_realizados',
            'id',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_realizacao', range.previousStartIso)
                .lte('data_realizacao', range.previousEndIso);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as ProcedimentoRealizadoIdRow[], error: null }),
      showClinical
        ? selectWithClinicScope<ProntuarioRow>(
            'prontuarios',
            'id, status',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_registro', range.startIso)
                .lte('data_registro', range.endIso);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as ProntuarioRow[], error: null }),
      showClinical
        ? selectWithClinicScope<ProntuarioRow>(
            'prontuarios',
            'id, status',
            context.clinicaId,
            (q) => {
              let query = q
                .gte('data_registro', range.previousStartIso)
                .lte('data_registro', range.previousEndIso);
              if (context.role === 'dentista') {
                query = query.eq('dentista_id', context.userId);
              }
              return query;
            }
          )
        : Promise.resolve({ data: [] as ProntuarioRow[], error: null }),
    ]);

    const daySummary: DashboardDaySummary = {
      totalHoje: 0,
      confirmadasHoje: 0,
      aguardandoHoje: 0,
    };

    if (showClinical) {
      const todayRows = agendaHojeRes.data.filter(
        (row) => normalizeAgendaStatus(row.status) !== 'cancelado'
      );
      daySummary.totalHoje = todayRows.length;
      for (const row of todayRows) {
        const st = normalizeAgendaStatus(row.status);
        if (st === 'confirmado' || st === 'atendido' || st === 'em_atendimento') {
          daySummary.confirmadasHoje += 1;
        } else if (st === 'espera' || st === 'agendado') {
          daySummary.aguardandoHoje += 1;
        }
      }
    }

    const receitaCur = showFinancial ? calcularReceitaRecebida(receitasCurRes.data) : null;
    const receitaPrev = showFinancial ? calcularReceitaRecebida(receitasPrevRes.data) : null;
    const aReceber = showFinancial ? calcularReceitaPendente(receitasPendentesRes.data) : null;

    const compCur = showClinical
      ? calcularTaxaComparecimento(agendaCurRes.data.map((r) => r.status))
      : null;
    const compPrev = showClinical
      ? calcularTaxaComparecimento(agendaPrevRes.data.map((r) => r.status))
      : null;

    const novosCur =
      showClinical && context.role !== 'dentista' ? pacientesCurRes.data.length : null;
    const novosPrev =
      showClinical && context.role !== 'dentista' ? pacientesPrevRes.data.length : null;

    const procsCur = showClinical ? procsCurRes.data.length : null;
    const procsPrev = showClinical ? procsPrevRes.data.length : null;

    const prontCur = showClinical
      ? prontuariosCurRes.data.filter((r) => r.status !== 'cancelada').length
      : null;
    const prontPrev = showClinical
      ? prontuariosPrevRes.data.filter((r) => r.status !== 'cancelada').length
      : null;

    return {
      success: true,
      data: {
        context,
        periodKey,
        periodLabel: periodKey === '7d' ? 'Últimos 7 dias' : periodKey === '30d' ? 'Últimos 30 dias' : periodKey === '90d' ? 'Últimos 90 dias' : periodKey === 'today' ? 'Hoje' : periodKey === 'mes_anterior' ? 'Mês anterior' : 'Mês atual',
        daySummary,
        receitaRecebida: showFinancial
          ? {
              value: receitaCur,
              previousValue: receitaPrev,
              deltaPercent: calcularVariacaoPercentual(receitaCur, receitaPrev),
            }
          : null,
        aReceber,
        comparecimento: showClinical
          ? {
              value: compCur,
              previousValue: compPrev,
              deltaPercent: calcularVariacaoPercentual(compCur, compPrev),
            }
          : null,
        pacientesNovos:
          showClinical && context.role !== 'dentista'
            ? {
                value: novosCur,
                previousValue: novosPrev,
                deltaPercent: calcularVariacaoPercentual(novosCur, novosPrev),
              }
            : null,
        procedimentosRealizados: showClinical
          ? {
              value: procsCur,
              previousValue: procsPrev,
              deltaPercent: calcularVariacaoPercentual(procsCur, procsPrev),
            }
          : null,
        prontuariosRegistrados: showClinical
          ? {
              value: prontCur,
              previousValue: prontPrev,
              deltaPercent: calcularVariacaoPercentual(prontCur, prontPrev),
            }
          : null,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar KPIs do dashboard.';
    return { success: false, error: message };
  }
}
