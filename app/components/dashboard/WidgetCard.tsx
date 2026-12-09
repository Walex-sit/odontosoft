'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface WidgetCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  skeletonHeightClass?: string;
  className?: string;
  interactive?: boolean;
}

export function WidgetCard({
  title,
  subtitle,
  action,
  children,
  isLoading = false,
  error = null,
  onRetry,
  skeletonHeightClass = 'h-[260px]',
  className = '',
  interactive = false,
}: WidgetCardProps) {
  return (
    <section
      aria-label={title}
      className={`bento-card ${interactive ? 'bento-card-interactive' : ''} rounded-3xl shadow-bento min-w-0 p-6 flex flex-col ${className}`}
    >
      <header className="flex items-start justify-between gap-3 mb-4 min-w-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>

      {isLoading ? (
        <div
          className={`${skeletonHeightClass} w-full rounded-xl bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse`}
          aria-busy="true"
          aria-label={`Carregando ${title}`}
        />
      ) : error ? (
        <div
          className={`${skeletonHeightClass} w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 flex flex-col items-center justify-center text-center gap-3`}
          role="alert"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          <p className="text-sm text-slate-700 dark:text-slate-300 max-w-xs">
            Não foi possível carregar este bloco.
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
          )}
        </div>
      ) : (
        <div className="flex-1 min-w-0 flex flex-col">{children}</div>
      )}
    </section>
  );
}
