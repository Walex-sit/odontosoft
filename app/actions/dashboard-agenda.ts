'use server';

import { canViewClinicalWidgets, requireActiveClinic } from '@/app/lib/auth-guards';
import { normalizeAgendaStatus } from '@/app/lib/agenda-status';
import { selectWithClinicScope } from '@/app/lib/dashboard-server-helpers';
import type {
  DashboardAgendaItem,
  DashboardAgendaPayload,
} from '@/app/lib/dashboard-types';
import {
  aggregateStatusDistribution,
  classifyNewVsReturningPatients,
} from '@/app/lib/dashboard-utils';
import {
  addDaysToDateString,
  getPeriodRangeSaoPaulo,
  toSaoPauloDateString,
  type DashboardPeriodKey,
} from '@/app/lib/date-sao-paulo';

interface AgendamentoRaw {
  id: string;
  data_consulta: string | null;
  hora_consulta: string | null;
  hora_fim?: string | null;
  paciente_id: string | null;
  dentista_id: string | null;
  procedimento?: string | null;
  status: string | null;
}

interface PacienteRaw {
  id: string;
  nome: string | null;
  created_at: string | null;
}

interface ProfissionalRaw {
  id: string;
  nome: string | null;
}

export async function fetchDashboardAgenda(
  periodKey: DashboardPeriodKey = '30d'
): Promise<{ success: boolean; data?: DashboardAgendaPayload; error?: string }> {
  try {
    const context = await requireActiveClinic();
    if (!canViewClinicalWidgets(context.role)) {
      return { success: false, error: 'Acesso negado aos dados clínicos.' };
    }

    const todayStr = toSaoPauloDateString();
    // 14-day strip: 2 days before today through 11 days ahead
    const stripStart = addDaysToDateString(todayStr, -2);
    const stripEnd = addDaysToDateString(stripStart, 13);
    const periodRange = getPeriodRangeSaoPaulo(periodKey);

    const [stripAgendaRes, periodAgendaRes, pacientesAllRes, dentistasRes] =
      await Promise.all([
        selectWithClinicScope<AgendamentoRaw>(
          'agendamentos',
          'id, data_consulta, hora_consulta, hora_fim, paciente_id, dentista_id, procedimento, status',
          context.clinicaId,
          (q) => {
            let query = q.gte('data_consulta', stripStart).lte('data_consulta', stripEnd);
            if (context.role === 'dentista') {
              query = query.eq('dentista_id', context.userId);
            }
            return query.order('data_consulta', { ascending: true });
          }
        ),
        selectWithClinicScope<AgendamentoRaw>(
          'agendamentos',
          'id, paciente_id, status, data_consulta',
          context.clinicaId,
          (q) => {
            let query = q
              .gte('data_consulta', periodRange.startDate)
              .lte('data_consulta', periodRange.endDate);
            if (context.role === 'dentista') {
              query = query.eq('dentista_id', context.userId);
            }
            return query;
          }
        ),
        selectWithClinicScope<PacienteRaw>(
          'pacientes',
          'id, nome, created_at',
          context.clinicaId,
          (q) => q.limit(5000)
        ),
        selectWithClinicScope<ProfissionalRaw>(
          'user_profiles',
          'id, nome',
          context.clinicaId,
          (q) => q.limit(500)
        ),
      ]);

    const pacienteNomeMap = new Map<string, string>();
    const pacienteCreatedMap = new Map<string, string | null>();
    const patientsInPeriod: Array<{ id: string; created_at?: string | null }> = [];
    const periodStartMs = Date.parse(periodRange.startIso);
    const periodEndMs = Date.parse(periodRange.endIso);

    for (const p of pacientesAllRes.data) {
      pacienteNomeMap.set(p.id, p.nome || 'Paciente sem nome');
      pacienteCreatedMap.set(p.id, p.created_at ?? null);
      if (p.created_at) {
        const ms = Date.parse(p.created_at);
        if (!Number.isNaN(ms) && ms >= periodStartMs && ms <= periodEndMs) {
          patientsInPeriod.push({ id: p.id, created_at: p.created_at });
        }
      }
    }

    const dentistaNomeMap = new Map<string, string>();
    for (const d of dentistasRes.data) {
      dentistaNomeMap.set(d.id, d.nome || 'Profissional');
    }

    const items: DashboardAgendaItem[] = stripAgendaRes.data
      .filter((row) => Boolean(row.data_consulta))
      .map((row) => ({
        id: row.id,
        dataConsulta: row.data_consulta as string,
        horaConsulta: (row.hora_consulta || '00:00').slice(0, 5),
        horaFim: row.hora_fim ? row.hora_fim.slice(0, 5) : null,
        pacienteId: row.paciente_id,
        pacienteNome: row.paciente_id
          ? pacienteNomeMap.get(row.paciente_id) || 'Paciente'
          : 'Paciente',
        dentistaId: row.dentista_id,
        dentistaNome: row.dentista_id
          ? dentistaNomeMap.get(row.dentista_id) || 'Dentista'
          : 'Dentista',
        procedimento: row.procedimento || null,
        status: normalizeAgendaStatus(row.status),
      }))
      .sort((a, b) => {
        if (a.dataConsulta !== b.dataConsulta) {
          return a.dataConsulta.localeCompare(b.dataConsulta);
        }
        return a.horaConsulta.localeCompare(b.horaConsulta);
      });

    const statusDistribution = aggregateStatusDistribution(
      periodAgendaRes.data.map((a) => a.status)
    );

    const patientsBreakdown =
      context.role === 'dentista'
        ? { novos: 0, recorrentes: 0, totalAtendidos: 0 }
        : classifyNewVsReturningPatients(
            patientsInPeriod,
            periodAgendaRes.data,
            pacienteCreatedMap,
            periodRange.startIso
          );

    return {
      success: true,
      data: {
        startDate: stripStart,
        endDate: stripEnd,
        items,
        statusDistribution,
        totalPeriodCount: periodAgendaRes.data.length,
        patientsBreakdown,
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erro ao carregar agenda e pacientes.';
    return { success: false, error: message };
  }
}
