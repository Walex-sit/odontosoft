'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Package,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { DashboardAlertItem } from '@/app/lib/dashboard-types';
import { formatNumberCompact } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

interface AttentionAlertsCardProps {
  alerts: DashboardAlertItem[] | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

function getCategoryIcon(category: DashboardAlertItem['category']) {
  switch (category) {
    case 'estoque':
      return Package;
    case 'lgpd':
      return ShieldAlert;
    case 'receitas':
      return Wallet;
    case 'consultas_sem_baixa':
      return ClipboardCheck;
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
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-7',
}: AttentionAlertsCardProps) {
  return (
    <WidgetCard
      title="Atenção e Pendências"
      subtitle="Itens operacionais que exigem conferência"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[240px]"
      className={className}
    >
      {!alerts || alerts.length === 0 ? (
        <div className="h-[210px] flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <CheckCircle2 className="w-6 h-6 text-teal-700 dark:text-teal-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Nenhuma pendência encontrada
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Agenda, consentimentos LGPD e lançamentos estão em dia.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5 min-w-0">
          {alerts.map((alert) => {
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
