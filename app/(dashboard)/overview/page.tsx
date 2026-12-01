'use client';

import React, { useCallback, useState } from 'react';
import { fetchDashboardAgenda } from '@/app/actions/dashboard-agenda';
import { fetchDashboardKpis } from '@/app/actions/dashboard-kpis';
import { fetchReceitaDespesa6Meses } from '@/app/actions/dashboard-receita-despesa';
import { useAuth } from '@/app/components/RequireAuth';
import { useClinica } from '@/app/contexts/ClinicaContext';
import { AgendaDateStripWidget } from '@/app/components/dashboard/AgendaDateStripWidget';
import { AgendaStatusAndPatientsCard } from '@/app/components/dashboard/AgendaStatusAndPatientsCard';
import { DashboardHeader } from '@/app/components/dashboard/DashboardHeader';
import { DashboardShell } from '@/app/components/dashboard/DashboardShell';
import { KpiGrid } from '@/app/components/dashboard/KpiGrid';
import { ReceitaDespesaChart } from '@/app/components/dashboard/ReceitaDespesaChart';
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

  const role: DashboardRole = kpisCache.data?.context.role ?? (profile?.role as DashboardRole) ?? 'recepcao';
  const showFinancial =
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'financeiro';
  const showClinical =
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'dentista' || role === 'recepcao';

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

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([
      kpisCache.refresh(),
      showFinancial ? receitaDespesaCache.refresh() : Promise.resolve(),
      showClinical ? agendaCache.refresh() : Promise.resolve(),
    ]);
  }, [kpisCache, receitaDespesaCache, agendaCache, showFinancial, showClinical]);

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
          receitaDespesaCache.isRevalidating ||
          agendaCache.isRevalidating
        }
        onRefresh={handleRefreshAll}
      />

      <KpiGrid
        data={kpisCache.data}
        role={role}
        isLoading={kpisCache.isLoading}
        error={kpisCache.error}
        onRetry={kpisCache.refresh}
      />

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

      {showFinancial && (
        <ReceitaDespesaChart
          data={receitaDespesaCache.data}
          isLoading={receitaDespesaCache.isLoading}
          error={receitaDespesaCache.error}
          onRetry={receitaDespesaCache.refresh}
          className="col-span-1 md:col-span-2 xl:col-span-12"
        />
      )}
    </DashboardShell>
  );
}
