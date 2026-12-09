'use server';

import {
  canViewClinicalWidgets,
  canViewFinancialWidgets,
  isClinicAdminRole,
  requireDashboardClinic as requireActiveClinic,
  selectWithClinicScope,
} from '@/app/lib/dashboard-server-helpers';
import type {
  ClinicPlanUsage,
  DashboardAlertItem,
  DashboardAttentionPayload,
  OnboardingStepItem,
} from '@/app/lib/dashboard-types';
import { toSaoPauloDateString } from '@/app/lib/date-sao-paulo';
import { resolveClinicPlan } from '@/app/lib/plans';
import { supabaseAdmin } from '@/app/lib/supabaseAdmin';

interface EstoqueRow {
  id: string;
  quantidade?: number | null;
  minimo?: number | null;
  quantidade_minima?: number | null;
}

interface PacienteLgpdRow {
  id: string;
  lgpd_aceite?: boolean | null;
}

interface ReceitaPendenteRow {
  id: string;
  status: string | null;
}

interface DespesaPendenteRow {
  id: string;
  status: string | null;
}

interface AgendamentoPendenteRow {
  id: string;
  status: string | null;
  data_consulta: string | null;
  dentista_id?: string | null;
}

interface ClinicaRecord {
  id: string;
  nome?: string | null;
  cnpj?: string | null;
  plano?: string | null;
  status?: string | null;
  trial_ends_at?: string | null;
  assinatura_vencimento?: string | null;
}

export async function fetchDashboardAlerts(): Promise<{
  success: boolean;
  data?: DashboardAttentionPayload;
  error?: string;
}> {
  try {
    const context = await requireActiveClinic();
    const todayStr = toSaoPauloDateString();

    const isAdmin = isClinicAdminRole(context.role);
    const showFinancial = canViewFinancialWidgets(context.role);
    const showClinical = canViewClinicalWidgets(context.role);
    const isDentist = context.role === 'dentista';
    const isReception = context.role === 'recepcao';

    const [
      estoqueRes,
      pacientesRes,
      receitasRes,
      despesasRes,
      agendaPassadaRes,
      agendaFuturaRes,
      equipeRes,
      clinicaRes,
    ] = await Promise.all([
      isAdmin
        ? selectWithClinicScope<EstoqueRow>(
            'estoque',
            'id, quantidade, minimo',
            context.clinicaId,
            (q) => q.limit(1000)
          ).catch(() => ({ data: [] as EstoqueRow[], error: null }))
        : Promise.resolve({ data: [] as EstoqueRow[], error: null }),
      isAdmin && !isDentist
        ? selectWithClinicScope<PacienteLgpdRow>(
            'pacientes',
            'id, lgpd_aceite',
            context.clinicaId,
            (q) => q.limit(5000)
          )
        : Promise.resolve({ data: [] as PacienteLgpdRow[], error: null }),
      showFinancial
        ? selectWithClinicScope<ReceitaPendenteRow>(
            'receitas',
            'id, status',
            context.clinicaId,
            (q) => q.limit(5000)
          )
        : Promise.resolve({ data: [] as ReceitaPendenteRow[], error: null }),
      showFinancial
        ? selectWithClinicScope<DespesaPendenteRow>(
            'despesas',
            'id, status',
            context.clinicaId,
            (q) => q.limit(5000)
          )
        : Promise.resolve({ data: [] as DespesaPendenteRow[], error: null }),
      showClinical
        ? selectWithClinicScope<AgendamentoPendenteRow>(
            'agendamentos',
            'id, status, data_consulta, dentista_id',
            context.clinicaId,
            (q) => {
              let query = q.lt('data_consulta', todayStr);
              if (isDentist) {
                query = query.eq('dentista_id', context.userId);
              }
              return query.limit(2000);
            }
          )
        : Promise.resolve({ data: [] as AgendamentoPendenteRow[], error: null }),
      showClinical
        ? selectWithClinicScope<AgendamentoPendenteRow>(
            'agendamentos',
            'id, status, data_consulta, dentista_id',
            context.clinicaId,
            (q) => {
              let query = q.gte('data_consulta', todayStr);
              if (isDentist) {
                query = query.eq('dentista_id', context.userId);
              }
              return query.limit(1000);
            }
          )
        : Promise.resolve({ data: [] as AgendamentoPendenteRow[], error: null }),
      isAdmin
        ? selectWithClinicScope<{ id: string; role: string | null }>(
            'user_profiles',
            'id, role',
            context.clinicaId,
            (q) => q.limit(500)
          )
        : Promise.resolve({ data: [] as Array<{ id: string; role: string | null }>, error: null }),
      isAdmin && context.clinicaId
        ? supabaseAdmin
            .from('clinicas')
            .select('id, nome, cnpj')
            .eq('id', context.clinicaId)
            .maybeSingle()
        : Promise.resolve({ data: null as ClinicaRecord | null, error: null }),
    ]);

    const alerts: DashboardAlertItem[] = [];

    if (showFinancial && !receitasRes.error) {
      const pendentes = receitasRes.data.filter((r) => {
        const st = (r.status ?? '').trim().toLowerCase();
        return st === 'pendente' || st === 'aberto' || st === 'aguardando';
      }).length;
      if (pendentes > 0) {
        alerts.push({
          id: 'receitas-pendentes',
          category: 'receitas',
          title: 'Cobranças e receitas pendentes',
          description: `${pendentes} ${pendentes === 1 ? 'lançamento aguardando' : 'lançamentos aguardando'} recebimento.`,
          count: pendentes,
          severity: 'warning',
          href: '/financeiro',
          actionLabel: 'Abrir financeiro',
        });
      }
    }

    if (showFinancial && !despesasRes.error) {
      const despPendentes = despesasRes.data.filter((d) => {
        const st = (d.status ?? '').trim().toLowerCase();
        return st === 'pendente' || st === 'aberto' || st === 'aguardando';
      }).length;
      if (despPendentes > 0) {
        alerts.push({
          id: 'despesas-pendentes',
          category: 'despesas',
          title: 'Contas a pagar pendentes',
          description: `${despPendentes} ${despPendentes === 1 ? 'despesa pendente' : 'despesas pendentes'} de baixa.`,
          count: despPendentes,
          severity: 'warning',
          href: '/despesas',
          actionLabel: 'Ver despesas',
        });
      }
    }

    if (showClinical && !agendaFuturaRes.error) {
      if (isDentist) {
        const hojePendentes = agendaFuturaRes.data.filter((a) => {
          const st = (a.status ?? '').trim().toLowerCase();
          return (
            a.data_consulta === todayStr &&
            (!st || st === 'agendado' || st === 'confirmado' || st === 'aguardando' || st === 'espera')
          );
        }).length;
        if (hojePendentes > 0) {
          alerts.push({
            id: 'proximos-atendimentos',
            category: 'proximos_atendimentos',
            title: 'Seus atendimentos de hoje',
            description: `${hojePendentes} ${hojePendentes === 1 ? 'consulta prevista' : 'consultas previstas'} para hoje.`,
            count: hojePendentes,
            severity: 'info',
            href: '/agenda',
            actionLabel: 'Abrir agenda',
          });
        }
      } else if (isAdmin || isReception) {
        const aguardandoConfirmacao = agendaFuturaRes.data.filter((a) => {
          const st = (a.status ?? '').trim().toLowerCase();
          return !st || st === 'agendado';
        }).length;
        if (aguardandoConfirmacao > 0) {
          alerts.push({
            id: 'confirmacao-agenda',
            category: 'confirmacao_agenda',
            title: 'Consultas aguardando confirmação',
            description: `${aguardandoConfirmacao} ${aguardandoConfirmacao === 1 ? 'horário futuro ainda sem' : 'horários futuros ainda sem'} confirmação.`,
            count: aguardandoConfirmacao,
            severity: 'warning',
            href: '/agenda',
            actionLabel: 'Confirmar agenda',
          });
        }
      }
    }

    if (showClinical && !agendaPassadaRes.error) {
      const semBaixa = agendaPassadaRes.data.filter((a) => {
        const st = (a.status ?? '').trim().toLowerCase();
        return !st || st === 'agendado' || st === 'confirmado' || st === 'aguardando' || st === 'espera';
      }).length;
      if (semBaixa > 0) {
        alerts.push({
          id: 'consultas-sem-baixa',
          category: 'consultas_sem_baixa',
          title: 'Consultas passadas sem baixa',
          description: `${semBaixa} ${semBaixa === 1 ? 'consulta anterior' : 'consultas anteriores'} sem atualização de status.`,
          count: semBaixa,
          severity: 'critical',
          href: '/agenda',
          actionLabel: 'Atualizar agenda',
        });
      }
    }

    if (isAdmin && !estoqueRes.error) {
      const baixoMinimo = estoqueRes.data.filter((item) => {
        const qty = Number(item.quantidade ?? 0);
        const min = Number(item.minimo ?? item.quantidade_minima ?? 0);
        return min > 0 && qty < min;
      }).length;

      if (baixoMinimo > 0) {
        alerts.push({
          id: 'estoque-minimo',
          category: 'estoque',
          title: 'Estoque abaixo do mínimo',
          description: `${baixoMinimo} ${baixoMinimo === 1 ? 'item precisa' : 'itens precisam'} de reposição.`,
          count: baixoMinimo,
          severity: 'warning',
          href: '/estoque',
          actionLabel: 'Ver estoque',
        });
      }
    }

    if (isAdmin && !pacientesRes.error) {
      const lgpdPendentes = pacientesRes.data.filter((p) => p.lgpd_aceite !== true).length;
      if (lgpdPendentes > 0) {
        alerts.push({
          id: 'lgpd-pendente',
          category: 'lgpd',
          title: 'Consentimentos LGPD pendentes',
          description: `${lgpdPendentes} ${lgpdPendentes === 1 ? 'paciente sem' : 'pacientes sem'} aceite LGPD registrado.`,
          count: lgpdPendentes,
          severity: 'info',
          href: '/pacientes',
          actionLabel: 'Revisar pacientes',
        });
      }
    }

    let planUsage: ClinicPlanUsage | null = null;
    let onboardingSteps: OnboardingStepItem[] = [];

    if (isAdmin) {
      const clinica = (clinicaRes.data as ClinicaRecord | null) ?? null;
      const planDef = resolveClinicPlan(clinica?.plano ?? 'trial');

      let trialDaysLeft: number | null = null;
      if (clinica?.trial_ends_at) {
        const diffMs = Date.parse(clinica.trial_ends_at) - Date.now();
        trialDaysLeft = Math.max(0, Math.ceil(diffMs / 86_400_000));
      }

      const profissionaisAtivos = equipeRes.data.length;

      planUsage = {
        planoId: planDef.id,
        planoNome: planDef.nome,
        status: clinica?.status || 'Ativo',
        trialDaysLeft,
        vencimento: clinica?.assinatura_vencimento ?? null,
        profissionaisAtivos,
        limiteProfissionais: planDef.limiteProfissionais,
      };

      const hasClinicIdentity = Boolean(clinica?.nome && clinica?.cnpj);
      const hasTeamMember = equipeRes.data.some((u) => u.id !== context.userId);
      const hasPatient = pacientesRes.data.length > 0;
      const hasRevenue = receitasRes.data.length > 0;

      const candidateSteps: OnboardingStepItem[] = [
        {
          id: 'clinic-profile',
          title: 'Completar dados e CNPJ da clínica',
          completed: hasClinicIdentity,
          href: '/configuracoes',
        },
        {
          id: 'invite-team',
          title: 'Cadastrar profissional ou recepção',
          completed: hasTeamMember,
          href: '/usuarios',
        },
        {
          id: 'first-patient',
          title: 'Cadastrar primeiro paciente',
          completed: hasPatient,
          href: '/pacientes',
        },
        {
          id: 'first-revenue',
          title: 'Registrar primeira receita',
          completed: hasRevenue,
          href: '/financeiro',
        },
      ];

      if (candidateSteps.some((step) => !step.completed)) {
        onboardingSteps = candidateSteps;
      }
    }

    return {
      success: true,
      data: {
        alerts,
        planUsage,
        onboardingSteps,
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erro ao carregar pendências e uso do plano.';
    return { success: false, error: message };
  }
}
