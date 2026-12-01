'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';

interface DashboardShellProps {
  isSuperAdminContext?: boolean;
  clinicaNome?: string;
  children: React.ReactNode;
}

export function DashboardShell({
  isSuperAdminContext = false,
  clinicaNome,
  children,
}: DashboardShellProps) {
  return (
    <div className="flex-1 w-full overflow-y-auto overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {isSuperAdminContext && (
        <div className="border-b border-teal-200 dark:border-teal-900/70 bg-teal-50 dark:bg-teal-950/40 px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-teal-900 dark:text-teal-200 font-medium min-w-0">
              <Shield className="w-4 h-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span className="truncate">
                Modo Super Admin — visualizando contexto de{' '}
                <strong>{clinicaNome || 'Clínica ativa'}</strong>
              </span>
            </div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-2 py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar ao Painel Global
            </Link>
          </div>
        </div>
      )}

      <div className="max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5">
          {children}
        </div>
      </div>
    </div>
  );
}
