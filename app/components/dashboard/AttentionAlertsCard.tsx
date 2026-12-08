'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Package,
  Receipt,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { DashboardAlertItem, DashboardRole } from '@/app/lib/dashboard-types';
import { formatNumberCompact } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

interface AttentionAlertsCardProps {
  alerts: DashboardAlertItem[] | null;
  role?: DashboardRole;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

const SEVERITY_RANK: Record<DashboardAlertItem['severity'], number> = {
  critical: 3,
  warning: 2,
  info: 1,
};

function getCategoryIcon(category: DashboardAlertItem['category']) {
  switch (category) {
    case 'estoque':
      return Package;
    case 'lgpd':
      return ShieldAlert;
    case 'receitas':
      return Wallet;
    case 'despesas':
      return Receipt;
    case 'confirmacao_agenda':
    case 'proximos_atendimentos':
      return CalendarClock;
    case 'consultas_sem_baixa':
      return ClipboardCheck;
    default:
      return AlertTriangle;
  }
}

function getSeverityBadge(severity: DashboardAlertItem['severity']): string {
  if (severity === 'critical') {
    return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80';
  }
  if (severity === 'warning') {
    return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80';
  }
  return 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80';
}

export function AttentionAlertsCard({
  alerts,
  role = 'admin',
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-7',
}: AttentionAlertsCardProps) {
  const sortedAlerts = useMemo(() => {
    if (!alerts || alerts.length === 0) return [];
    return [...alerts].sort((a, b) => {
      const rankDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (rankDiff !== 0) return rankDiff;
      return b.count - a.count;
    });
  }, [alerts]);

  const emptyShortcuts = useMemo(() => {
    if (role === 'financeiro') {
      return [
        { label: 'Abrir financeiro', href: '/financeiro' },
        { label: 'Ver despesas', href: '/despesas' },
      ];
    }
    if (role === 'dentista') {
      return [
        { label: 'Abrir minha agenda', href: '/agenda' },
        { label: 'Ver pacientes', href: '/pacientes' },
      ];
    }
    if (role === 'recepcao') {
      return [
        { label: 'Abrir agenda', href: '/agenda' },
        { label: 'Ver pacientes', href: '/pacientes' },
      ];
    }
    return [
      { label: 'Abrir agenda', href: '/agenda' },
      { label: 'Ver financeiro', href: '/financeiro' },
    ];
  }, [role]);

  return (
    <WidgetCard
      title="Radar de Pendências & Atenção"
      subtitle="Itens prioritários filtrados pelo seu perfil"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[340px]"
      className={className}
    >
      {sortedAlerts.length === 0 ? (
        <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center gap-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Nenhuma pendência prioritária no momento
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tudo está em dia dentro do seu escopo de acompanhamento.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {emptyShortcuts.map((shortcut) => (
              <Link
                key={shortcut.href}
                href={shortcut.href}
                className="inline-flex items-center min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                {shortcut.label}
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <ul className="space-y-2.5 min-w-0 max-h-[340px] overflow-y-auto pr-1">
          {sortedAlerts.map((alert) => {
            const Icon = getCategoryIcon(alert.category);
            return (
              <li
                key={alert.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 min-w-0"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`shrink-0 w-9 h-9 rounded-xl border flex items-center justify-center ${getSeverityBadge(alert.severity)}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {alert.title}
                      </p>
                      <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold tabular-nums px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                        {alert.severity === 'critical' && (
                          <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                        )}
                        {formatNumberCompact(alert.count)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                      {alert.description}
                    </p>
                  </div>
                </div>

                <Link
                  href={alert.href}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <span>{alert.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetCard>
  );
}
