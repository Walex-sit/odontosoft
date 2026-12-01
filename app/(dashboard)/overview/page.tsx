'use client';

import React, { useCallback, useState } from 'react';
import { fetchDashboardAgenda } from '@/app/actions/dashboard-agenda';
import { fetchDashboardAlerts } from '@/app/actions/dashboard-alerts';
import { fetchDashboardAnalytics } from '@/app/actions/dashboard-analytics';
import { fetchDashboardKpis } from '@/app/actions/dashboard-kpis';
import { fetchReceitaDespesa6Meses } from '@/app/actions/dashboard-receita-despesa';
import { useAuth } from '@/app/components/RequireAuth';
import { useClinica } from '@/app/contexts/ClinicaContext';
import { AgendaDateStripWidget } from '@/app/components/dashboard/AgendaDateStripWidget';
import { AgendaStatusAndPatientsCard } from '@/app/components/dashboard/AgendaStatusAndPatientsCard';
import { AttentionAlertsCard } from '@/app/components/dashboard/AttentionAlertsCard';
import { DashboardHeader } from '@/app/components/dashboard/DashboardHeader';
import { DashboardShell } from '@/app/components/dashboard/DashboardShell';
import { DentistProductionChart } from '@/app/components/dashboard/DentistProductionChart';
import { KpiGrid } from '@/app/components/dashboard/KpiGrid';
import { PlanUsageAndOnboardingCard } from '@/app/components/dashboard/PlanUsageAndOnboardingCard';
import { ReceitaDespesaChart } from '@/app/components/dashboard/ReceitaDespesaChart';
import { RevenueAreaChart } from '@/app/components/dashboard/RevenueAreaChart';
import { useDataCache } from '@/app/hooks/useDataCache';
import type { DashboardRole } from '@/app/lib/dashboard-types';
import type { DashboardPeriodKey } from '@/app/lib/date-sao-paulo';

export default function DashboardOverviewPage() {
  const { profile } = useAuth();
  const { clinica } = useClinica();
  const [period, setPeriod] = useState<DashboardPeriodKey>('30d');

  const kpiFetcher = useCallback(async () => {
    const res = await fetchDashboardKpis(period);
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Erro ao carregar KPIs.');
    }
    return res.data;
  }, [period]);

  const kpisCache = useDataCache(`dashboard:kpis:${period}`, kpiFetcher, Boolean(profile));

  const role: DashboardRole =
    kpisCache.data?.context.role ?? (profile?.role as DashboardRole) ?? 'recepcao';
  const isAdmin = role === 'admin' || role === 'admin_clinica' || role === 'super_admin';
  const showFinancial = isAdmin || role === 'financeiro';
  const showClinical = isAdmin || role === 'dentista' || role === 'recepcao';

  const agendaFetcher = useCallback(async () => {
    const res = await fetchDashboardAgenda(period);
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Erro ao carregar agenda e pacientes.');
    }
    return res.data;
  }, [period]);

  const agendaCache = useDataCache(
    `dashboard:agenda:${period}`,
    agendaFetcher,
    Boolean(profile) && showClinical
  );

  const analyticsFetcher = useCallback(async () => {
    const res = await fetchDashboardAnalytics(period);
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Erro ao carregar análises.');
    }
    return res.data;
  }, [period]);

  const analyticsCache = useDataCache(
    `dashboard:analytics:${period}`,
    analyticsFetcher,
    Boolean(profile) && showFinancial
  );

  const receitaDespesaFetcher = useCallback(async () => {
    const res = await fetchReceitaDespesa6Meses();
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Erro ao carregar receitas e despesas.');
    }
    return res.data;
  }, []);

  const receitaDespesaCache = useDataCache(
    'dashboard:receita-despesa-6m',
    receitaDespesaFetcher,
    Boolean(profile) && showFinancial
  );

  const alertsFetcher = useCallback(async () => {
    const res = await fetchDashboardAlerts();
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Erro ao carregar pendências.');
    }
    return res.data;
  }, []);

  const alertsCache = useDataCache(
    'dashboard:alerts',
    alertsFetcher,
    Boolean(profile)
  );

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([
      kpisCache.refresh(),
      alertsCache.refresh(),
      showClinical ? agendaCache.refresh() : Promise.resolve(),
      showFinancial ? analyticsCache.refresh() : Promise.resolve(),
      showFinancial ? receitaDespesaCache.refresh() : Promise.resolve(),
    ]);
  }, [
    kpisCache,
    alertsCache,
    agendaCache,
    analyticsCache,
    receitaDespesaCache,
    showClinical,
    showFinancial,
  ]);

  const operadorNome =
    kpisCache.data?.context.operadorNome ||
    (profile?.nome && !profile.nome.includes('@') ? profile.nome : 'Operador');

  const clinicaNome =
    kpisCache.data?.context.clinicaNome ||
    clinica?.nome_exibido ||
    clinica?.nome ||
    'Clínica OdontoSoft';

  const isSuperAdminContext = kpisCache.data?.context.isSuperAdminContext ?? false;

  return (
    <DashboardShell isSuperAdminContext={isSuperAdminContext} clinicaNome={clinicaNome}>
      <DashboardHeader
        operadorNome={operadorNome}
        clinicaNome={clinicaNome}
        role={role}
        daySummary={kpisCache.data?.daySummary ?? null}
        period={period}
        onPeriodChange={setPeriod}
        updatedAt={kpisCache.updatedAt}
        isRefreshing={
          kpisCache.isRevalidating ||
          agendaCache.isRevalidating ||
          analyticsCache.isRevalidating ||
          receitaDespesaCache.isRevalidating ||
          alertsCache.isRevalidating
        }
        onRefresh={handleRefreshAll}
      />

      {/* 1. Quatro KPIs */}
      <KpiGrid
        data={kpisCache.data}
        role={role}
        isLoading={kpisCache.isLoading}
        error={kpisCache.error}
        onRetry={kpisCache.refresh}
      />

      {/* 2. Agenda (col 7) + Rosca de Status e Pacientes (col 5) */}
      {showClinical && (
        <>
          <AgendaDateStripWidget
            data={agendaCache.data}
            isLoading={agendaCache.isLoading}
            error={agendaCache.error}
            onRetry={agendaCache.refresh}
            className="col-span-1 md:col-span-2 xl:col-span-7"
          />
          <AgendaStatusAndPatientsCard
            data={agendaCache.data}
            role={role}
            isLoading={agendaCache.isLoading}
            error={agendaCache.error}
            onRetry={agendaCache.refresh}
            className="col-span-1 md:col-span-2 xl:col-span-5"
          />
        </>
      )}

      {/* 3. Análises: Área de receita (30d) + Produção por dentista + Receita x Despesa 6m */}
      {showFinancial && (
        <>
          <RevenueAreaChart
            data={analyticsCache.data?.dailyRevenue ?? null}
            basisLabel={analyticsCache.data?.revenueBasisLabel}
            isLoading={analyticsCache.isLoading}
            error={analyticsCache.error}
            onRetry={analyticsCache.refresh}
            className="col-span-1 md:col-span-2 xl:col-span-7"
          />
          <DentistProductionChart
            data={analyticsCache.data?.dentistProduction ?? null}
            isLoading={analyticsCache.isLoading}
            error={analyticsCache.error}
            onRetry={analyticsCache.refresh}
            className="col-span-1 md:col-span-2 xl:col-span-5"
          />
          <ReceitaDespesaChart
            data={receitaDespesaCache.data}
            isLoading={receitaDespesaCache.isLoading}
            error={receitaDespesaCache.error}
            onRetry={receitaDespesaCache.refresh}
            className="col-span-1 md:col-span-2 xl:col-span-12"
          />
        </>
      )}

      {/* 4. Atenção: Pendências acionáveis + Plano, uso e Primeiros passos */}
      <AttentionAlertsCard
        alerts={alertsCache.data?.alerts ?? null}
        isLoading={alertsCache.isLoading}
        error={alertsCache.error}
        onRetry={alertsCache.refresh}
        className={
          isAdmin
            ? 'col-span-1 md:col-span-2 xl:col-span-7'
            : 'col-span-1 md:col-span-2 xl:col-span-12'
        }
      />

      {isAdmin && (
        <PlanUsageAndOnboardingCard
          planUsage={alertsCache.data?.planUsage ?? null}
          onboardingSteps={alertsCache.data?.onboardingSteps ?? []}
          isLoading={alertsCache.isLoading}
          error={alertsCache.error}
          onRetry={alertsCache.refresh}
          className="col-span-1 md:col-span-2 xl:col-span-5"
        />
      )}
    </DashboardShell>
  );
}
