'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, CalendarPlus, DollarSign, RefreshCw, UserPlus } from 'lucide-react';
import type { DashboardDaySummary, DashboardRole } from '@/app/lib/dashboard-types';
import {
  formatSaoPauloHeaderDate,
  formatSaoPauloTime,
  type DashboardPeriodKey,
} from '@/app/lib/date-sao-paulo';
import { getGreetingSaoPaulo } from '@/app/lib/dashboard-utils';

const PERIOD_OPTIONS: Array<{ key: DashboardPeriodKey; label: string }> = [
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'mes_atual', label: 'Mês atual' },
  { key: 'mes_anterior', label: 'Mês anterior' },
];

interface DashboardHeaderProps {
  operadorNome: string;
  clinicaNome: string;
  role: DashboardRole;
  daySummary?: DashboardDaySummary | null;
  period: DashboardPeriodKey;
  onPeriodChange: (period: DashboardPeriodKey) => void;
  updatedAt: number | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function DashboardHeader({
  operadorNome,
  clinicaNome,
  role,
  daySummary,
  period,
  onPeriodChange,
  updatedAt,
  isRefreshing,
  onRefresh,
}: DashboardHeaderProps) {
  const greeting = getGreetingSaoPaulo();
  const dateLabel = formatSaoPauloHeaderDate();
  const updatedTimeLabel = updatedAt ? formatSaoPauloTime(new Date(updatedAt)) : null;

  const canCreateAppointment =
    role === 'admin' ||
    role === 'admin_clinica' ||
    role === 'super_admin' ||
    role === 'dentista' ||
    role === 'recepcao';
  const canCreatePatient =
    role === 'admin' ||
    role === 'admin_clinica' ||
    role === 'super_admin' ||
    role === 'recepcao';
  const canCreateCharge =
    role === 'admin' ||
    role === 'admin_clinica' ||
    role === 'super_admin' ||
    role === 'financeiro';

  const showClinicalSummary = role !== 'financeiro' && daySummary;

  let summaryText = '';
  if (showClinicalSummary) {
    if (daySummary.totalHoje === 0) {
      summaryText = 'Nenhuma consulta agendada para hoje';
    } else {
      const plural = daySummary.totalHoje === 1 ? 'consulta' : 'consultas';
      summaryText = `${daySummary.totalHoje} ${plural} hoje · ${daySummary.confirmadasHoje} confirmadas · ${daySummary.aguardandoHoje} aguardando`;
    }
  }

  return (
    <header className="col-span-1 md:col-span-2 xl:col-span-12 bento-card rounded-3xl shadow-bento p-5 sm:p-6 dashboard-enter">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 px-2.5 py-0.5 rounded-full max-w-[260px] truncate">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{clinicaNome}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{dateLabel}</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 break-words">
            {greeting}, {operadorNome}
          </h1>

          {summaryText ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">{summaryText}</p>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Visão financeira da clínica em tempo real sob demanda
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
          {/* Seletor de período */}
          <div
            role="group"
            aria-label="Selecionar período do dashboard"
            className="flex flex-wrap sm:inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-1 gap-0.5 w-full sm:w-auto"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = opt.key === period;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  aria-pressed={active}
                  className={`flex-1 sm:flex-initial min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    active
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Botão Atualizar + timestamp */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
            {updatedTimeLabel && (
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                · {updatedTimeLabel}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Ações rápidas por permissão */}
      {(canCreateAppointment || canCreatePatient || canCreateCharge) && (
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          {canCreateAppointment && (
            <Link
              href="/agenda"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <CalendarPlus className="w-4 h-4" />
              + Nova consulta
            </Link>
          )}
          {canCreatePatient && (
            <Link
              href="/pacientes"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              + Novo paciente
            </Link>
          )}
          {canCreateCharge && (
            <Link
              href="/financeiro"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <DollarSign className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              + Nova cobrança
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
