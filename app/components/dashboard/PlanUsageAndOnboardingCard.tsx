'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, CreditCard, Users } from 'lucide-react';
import type { ClinicPlanUsage, OnboardingStepItem } from '@/app/lib/dashboard-types';
import { WidgetCard } from './WidgetCard';

interface PlanUsageAndOnboardingCardProps {
  planUsage: ClinicPlanUsage | null;
  onboardingSteps: OnboardingStepItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

export function PlanUsageAndOnboardingCard({
  planUsage,
  onboardingSteps,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-5',
}: PlanUsageAndOnboardingCardProps) {
  const profissionaisRatio =
    planUsage && planUsage.limiteProfissionais && planUsage.limiteProfissionais > 0
      ? Math.min(100, Math.round((planUsage.profissionaisAtivos / planUsage.limiteProfissionais) * 100))
      : null;

  const vencimentoLabel = planUsage?.vencimento
    ? new Date(planUsage.vencimento).toLocaleDateString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
      })
    : '—';

  return (
    <WidgetCard
      title="Plano e Uso da Clínica"
      subtitle="Assinatura e capacidade de equipe"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[240px]"
      className={className}
      action={
        <Link
          href="/establishment/subscription"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Gerenciar plano
        </Link>
      }
    >
      {!planUsage ? (
        <div className="h-[200px] flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <CreditCard className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Dados do plano indisponíveis
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 min-w-0">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Plano atual</p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                  {planUsage.planoNome}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80">
                {planUsage.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200/80 dark:border-slate-800">
              <div>
                <p className="text-slate-500 dark:text-slate-400">
                  {planUsage.trialDaysLeft !== null ? 'Dias de trial' : 'Vencimento'}
                </p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {planUsage.trialDaysLeft !== null
                    ? `${planUsage.trialDaysLeft} dias`
                    : vencimentoLabel}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  Profissionais
                </p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {planUsage.profissionaisAtivos} /{' '}
                  {planUsage.limiteProfissionais !== null ? planUsage.limiteProfissionais : '—'}
                </p>
              </div>
            </div>

            {profissionaisRatio !== null && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-700 dark:bg-teal-500 rounded-full"
                  style={{ width: `${profissionaisRatio}%` }}
                />
              </div>
            )}
          </div>

          {onboardingSteps.length > 0 && (
            <div className="space-y-2 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Primeiros passos
              </p>
              <ul className="space-y-1.5">
                {onboardingSteps.map((step) => (
                  <li key={step.id}>
                    <Link
                      href={step.href}
                      className="flex items-center justify-between gap-2 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {step.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            step.completed
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'font-medium text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {step.title}
                        </span>
                      </span>
                      {!step.completed && (
                        <span className="shrink-0 text-teal-700 dark:text-teal-400 font-semibold">
                          Configurar
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </WidgetCard>
  );
}
