'use server';

import {
  canViewClinicalWidgets,
  canViewFinancialWidgets,
  requireDashboardClinic as requireActiveClinic,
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

export async function fetchDashboardKpis(
  periodKey: DashboardPeriodKey = '30d'
): Promise<{ success: boolean; data?: DashboardKpisResponse; error?: string }> {
  try {
    const context = await requireActiveClinic();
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
            (q) => q.gte('created_at', range.prevStartIso).lte('created_at', range.prevEndIso)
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
                .gte('data_consulta', range.prevStartDate)
                .lte('data_consulta', range.prevEndDate);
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
            (q) => q.gte('created_at', range.prevStartIso).lte('created_at', range.prevEndIso)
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
                .gte('data_realizacao', range.prevStartIso)
                .lte('data_realizacao', range.prevEndIso);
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
                .gte('data_registro', range.prevStartIso)
                .lte('data_registro', range.prevEndIso);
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
        if (st === 'confirmado' || st === 'atendido' || st === 'realizado' || st === 'concluido') {
          daySummary.confirmadasHoje += 1;
        } else if (st === 'aguardando' || st === 'agendado') {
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
        periodKey: range.key,
        periodLabel: range.label,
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
