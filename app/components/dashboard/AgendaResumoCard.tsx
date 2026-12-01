'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import type { DashboardDaySummary } from '@/app/lib/dashboard-types';
import { WidgetCard } from './WidgetCard';

interface AgendaResumoCardProps {
  daySummary: DashboardDaySummary | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function AgendaResumoCard({
  daySummary,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-5',
}: AgendaResumoCardProps) {
  return (
    <WidgetCard
      title="Resumo da Agenda Hoje"
      subtitle="Atendimentos agendados para a data atual"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[260px]"
      className={className}
      action={
        <Link
          href="/agenda"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Abrir agenda
        </Link>
      }
    >
      {!daySummary || daySummary.totalHoje === 0 ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <CalendarDays className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Nenhuma consulta marcada para hoje
          </p>
          <Link
            href="/agenda"
            className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Agendar consulta
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 my-auto">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total hoje</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {daySummary.totalHoje}
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/40 p-4">
            <p className="text-xs text-teal-800 dark:text-teal-300">Confirmadas</p>
            <p className="text-2xl font-bold text-teal-900 dark:text-teal-200 tabular-nums mt-1">
              {daySummary.confirmadasHoje}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/40 p-4">
            <p className="text-xs text-amber-800 dark:text-amber-300">Aguardando</p>
            <p className="text-2xl font-bold text-amber-900 dark:text-amber-200 tabular-nums mt-1">
              {daySummary.aguardandoHoje}
            </p>
          </div>
        </div>
      )}
    </WidgetCard>
  );
}
