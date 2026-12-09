'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Clock,
  FileText,
  Info,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { DashboardKpisResponse, DashboardRole } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL, formatNumberCompact } from '@/app/lib/dashboard-utils';
import { WidgetCard } from './WidgetCard';

function useAnimatedNumber(target: number | null, enabled: boolean): number | null {
  const hasAnimatedRef = useRef(false);
  const [animValue, setAnimValue] = useState<number | null>(null);

  useEffect(() => {
    if (target === null || !enabled || hasAnimatedRef.current) {
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    hasAnimatedRef.current = true;
    if (reducedMotion) {
      return;
    }

    const duration = 220;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress < 1) {
        setAnimValue(target * eased);
        rafId = requestAnimationFrame(tick);
      } else {
        setAnimValue(null);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, enabled]);

  return animValue !== null ? animValue : target;
}

interface KpiCardItemProps {
  label: string;
  tooltip: string;
  formattedValue: string;
  deltaPercent: number | null;
  subtitle?: string;
  icon: React.ElementType;
  isEmpty?: boolean;
  emptyHint?: string;
}

function KpiCardItem({
  label,
  tooltip,
  formattedValue,
  deltaPercent,
  subtitle,
  icon: Icon,
  isEmpty = false,
  emptyHint,
}: KpiCardItemProps) {
  return (
    <article
      className="bento-card bento-card-interactive rounded-3xl shadow-bento min-w-0 p-5 sm:p-6 flex flex-col justify-between gap-3"
      aria-label={label}
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 truncate">
            {label}
          </h3>
          <span
            tabIndex={0}
            role="note"
            aria-label={tooltip}
            title={tooltip}
            className="inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-help shrink-0"
          >
            <Info className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/70 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="min-w-0">
        <p className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums truncate">
          {formattedValue}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {deltaPercent !== null ? (
            <span
              className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md border tabular-nums ${
                deltaPercent >= 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70'
              }`}
            >
              {deltaPercent >= 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              {deltaPercent >= 0 ? '+' : ''}
              {deltaPercent.toFixed(1).replace('.', ',')}%
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {isEmpty && emptyHint ? emptyHint : subtitle || '—'}
            </span>
          )}
          {deltaPercent !== null && (
            <span className="text-slate-500 dark:text-slate-400 truncate">
              vs. período anterior
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

interface KpiGridProps {
  data: DashboardKpisResponse | null;
  role: DashboardRole;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function KpiGrid({ data, role, isLoading, error, onRetry }: KpiGridProps) {
  const showFinancial =
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'financeiro';
  const showClinical =
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'dentista' || role === 'recepcao';
  const showNewPatients =
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'recepcao';

  const animReceita = useAnimatedNumber(data?.receitaRecebida?.value ?? null, !isLoading);
  const animAReceber = useAnimatedNumber(data?.aReceber ?? null, !isLoading);
  const animComparecimento = useAnimatedNumber(data?.comparecimento?.value ?? null, !isLoading);
  const animPacientesNovos = useAnimatedNumber(data?.pacientesNovos?.value ?? null, !isLoading);
  const animProcedimentos = useAnimatedNumber(
    data?.procedimentosRealizados?.value ?? null,
    !isLoading
  );
  const animProntuarios = useAnimatedNumber(
    data?.prontuariosRegistrados?.value ?? null,
    !isLoading
  );

  if (isLoading) {
    return (
      <div className="col-span-1 md:col-span-2 xl:col-span-12 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="bento-card rounded-3xl shadow-bento h-[132px] p-5 sm:p-6 flex flex-col justify-between"
            aria-busy="true"
          >
            <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800 dashboard-skeleton-pulse" />
            <div className="h-7 w-28 rounded bg-slate-200 dark:bg-slate-800 dashboard-skeleton-pulse" />
            <div className="h-3 w-20 rounded bg-slate-100 dark:bg-slate-800/70 dashboard-skeleton-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="col-span-1 md:col-span-2 xl:col-span-12">
        <WidgetCard
          title="Indicadores Principais"
          error={error || 'Sem dados'}
          onRetry={onRetry}
          skeletonHeightClass="h-[110px]"
        >
          <div />
        </WidgetCard>
      </div>
    );
  }

  const cards: React.ReactNode[] = [];

  if (showFinancial && data.receitaRecebida) {
    const val = animReceita;
    cards.push(
      <KpiCardItem
        key="receita"
        label="Receita recebida"
        tooltip="Soma das receitas com status pago/recebido criadas no período selecionado."
        formattedValue={val === null ? '—' : formatCurrencyBRL(val)}
        deltaPercent={data.receitaRecebida.deltaPercent}
        subtitle="Sem base anterior"
        icon={Wallet}
        isEmpty={val === 0}
        emptyHint="Sem recebimentos no período"
      />
    );

    cards.push(
      <KpiCardItem
        key="a_receber"
        label="A receber"
        tooltip="Receitas pendentes com data até hoje (America/Sao_Paulo)."
        formattedValue={animAReceber === null ? '—' : formatCurrencyBRL(animAReceber)}
        deltaPercent={null}
        subtitle="Pendentes até hoje"
        icon={Clock}
        isEmpty={animAReceber === 0}
        emptyHint="Nenhuma pendência até hoje"
      />
    );
  }

  if (showClinical && data.comparecimento) {
    const compVal = animComparecimento;
    cards.push(
      <KpiCardItem
        key="comparecimento"
        label="Comparecimento"
        tooltip="Percentual de consultas atendidas sobre o total de atendidas + faltas no período."
        formattedValue={
          compVal === null ? '—' : `${compVal.toFixed(1).replace('.', ',')}%`
        }
        deltaPercent={data.comparecimento.deltaPercent}
        subtitle="Sem consultas finalizadas"
        icon={Activity}
        isEmpty={compVal === null}
        emptyHint="Sem base de comparecimento"
      />
    );
  }

  if (showNewPatients && data.pacientesNovos) {
    const novosVal = animPacientesNovos;
    cards.push(
      <KpiCardItem
        key="pacientes_novos"
        label="Pacientes novos"
        tooltip="Pacientes cadastrados dentro do período selecionado."
        formattedValue={novosVal === null ? '—' : formatNumberCompact(Math.round(novosVal))}
        deltaPercent={data.pacientesNovos.deltaPercent}
        subtitle="Sem base anterior"
        icon={UserPlus}
        isEmpty={novosVal === 0}
        emptyHint="Nenhum cadastro no período"
      />
    );
  }

  if (showClinical && data.procedimentosRealizados) {
    const procsVal = animProcedimentos;
    cards.push(
      <KpiCardItem
        key="procedimentos_realizados"
        label="Procedimentos realizados"
        tooltip="Quantidade de procedimentos clínicos realizados no período selecionado."
        formattedValue={procsVal === null ? '—' : formatNumberCompact(Math.round(procsVal))}
        deltaPercent={data.procedimentosRealizados.deltaPercent}
        subtitle="Sem base anterior"
        icon={ClipboardCheck}
        isEmpty={procsVal === 0}
        emptyHint="Nenhum procedimento no período"
      />
    );
  }

  if (showClinical && data.prontuariosRegistrados) {
    const prontVal = animProntuarios;
    cards.push(
      <KpiCardItem
        key="prontuarios_registrados"
        label="Prontuários registrados"
        tooltip="Evoluções clínicas registradas (não canceladas) no período selecionado."
        formattedValue={prontVal === null ? '—' : formatNumberCompact(Math.round(prontVal))}
        deltaPercent={data.prontuariosRegistrados.deltaPercent}
        subtitle="Sem base anterior"
        icon={FileText}
        isEmpty={prontVal === 0}
        emptyHint="Nenhum registro no período"
      />
    );
  }

  const gridColsClass =
    cards.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : cards.length === 3
        ? 'grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  return (
    <div
      className={`col-span-1 md:col-span-2 xl:col-span-12 grid ${gridColsClass} gap-4 sm:gap-5 dashboard-enter`}
    >
      {cards}
    </div>
  );
}
