'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { PieChart as PieIcon, Repeat, UserPlus } from 'lucide-react';
import type { DashboardAgendaPayload, DashboardRole } from '@/app/lib/dashboard-types';
import { formatNumberCompact } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

const AgendaStatusDonutInner = dynamic(() => import('./AgendaStatusDonutInner'), {
  ssr: false,
  loading: () => (
    <div className="h-[180px] w-full rounded-xl bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse" />
  ),
});

interface AgendaStatusAndPatientsCardProps {
  data: DashboardAgendaPayload | null;
  role: DashboardRole;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function AgendaStatusAndPatientsCard({
  data,
  role,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-5',
}: AgendaStatusAndPatientsCardProps) {
  const showPatientCards = role !== 'dentista';
  const dist = data?.statusDistribution ?? [];
  const total = data?.totalPeriodCount ?? 0;

  return (
    <WidgetCard
      title="Status da Agenda e Pacientes"
      subtitle="Distribuição no período selecionado"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[380px]"
      className={className}
    >
      <div className="flex-1 flex flex-col justify-between gap-4 min-w-0">
        {dist.length === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <PieIcon className="w-6 h-6 text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Sem consultas registradas no período
            </p>
            <Link
              href="/agenda"
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-2 py-1"
            >
              Ir para a agenda
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3 min-w-0">
            <div
              role="img"
              aria-label={`Distribuição de status da agenda: ${total} consultas no período.`}
            >
              <AgendaStatusDonutInner data={dist} total={total} />
            </div>

            <ul className="space-y-1.5 min-w-0" aria-label="Legenda de status">
              {dist.slice(0, 5).map((item) => (
                <li
                  key={item.status}
                  className="flex items-center justify-between gap-2 text-xs min-w-0"
                >
                  <span className="flex items-center gap-2 min-w-0 text-slate-700 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {item.count} ({item.percentage}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {showPatientCards && (
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 min-w-0">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="truncate font-medium">Pacientes novos</span>
                <UserPlus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
              </div>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                {data ? formatNumberCompact(data.patientsBreakdown.novos) : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Cadastrados no período
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="truncate font-medium">Recorrentes</span>
                <Repeat className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 shrink-0" />
              </div>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
                {data ? formatNumberCompact(data.patientsBreakdown.recorrentes) : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Atendidos com cadastro prévio
              </p>
            </div>
          </div>
        )}
      </div>
    </WidgetCard>
  );
}
