'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { AGENDA_STATUS_META } from '@/app/lib/agenda-status';
import type { DashboardAgendaPayload } from '@/app/lib/dashboard-types';
import { buildDateStrip, toSaoPauloDateString } from '@/app/lib/date-sao-paulo';
import { WidgetCard } from './WidgetCard';

interface AgendaDateStripWidgetProps {
  data: DashboardAgendaPayload | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}

function formatDayButton(dateStr: string): { weekday: string; dayNum: string; full: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'short',
  })
    .format(dt)
    .replace('.', '');
  const full = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dt);

  return {
    weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1, 3),
    dayNum: String(d).padStart(2, '0'),
    full,
  };
}

export function AgendaDateStripWidget({
  data,
  isLoading,
  error,
  onRetry,
  className = 'col-span-1 md:col-span-2 xl:col-span-7',
}: AgendaDateStripWidgetProps) {
  const todayStr = toSaoPauloDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const days = useMemo(() => {
    const start = data?.startDate || todayStr;
    return buildDateStrip(start, 14);
  }, [data?.startDate, todayStr]);

  const activeDate = days.includes(selectedDate) ? selectedDate : days[0] || todayStr;

  const countsByDay = useMemo(() => {
    const map = new Map<string, number>();
    if (!data?.items) return map;
    for (const item of data.items) {
      map.set(item.dataConsulta, (map.get(item.dataConsulta) ?? 0) + 1);
    }
    return map;
  }, [data]);

  const dayAppointments = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => item.dataConsulta === activeDate);
  }, [data, activeDate]);

  const scrollStripBy = (deltaPx: number) => {
    stripRef.current?.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = Math.min(days.length - 1, index + 1);
    else if (e.key === 'ArrowLeft') nextIndex = Math.max(0, index - 1);
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = days.length - 1;

    if (nextIndex >= 0) {
      e.preventDefault();
      const targetDate = days[nextIndex];
      setSelectedDate(targetDate);
      const btn = buttonRefs.current[nextIndex];
      btn?.focus();
      btn?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
  };

  return (
    <WidgetCard
      title="Agenda da Clínica"
      subtitle="Selecione um dia para visualizar os horários"
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      skeletonHeightClass="h-[380px]"
      className={className}
      action={
        <Link
          href="/agenda"
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded px-1.5 py-1"
        >
          Agenda completa
        </Link>
      }
    >
      {/* Tira de datas com setas, snap e navegação por teclado */}
      <div className="flex items-center gap-1.5 mb-4 min-w-0">
        <button
          type="button"
          onClick={() => scrollStripBy(-220)}
          aria-label="Rolar datas para a esquerda"
          className="shrink-0 w-9 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={stripRef}
          role="listbox"
          aria-label="Selecionar data da agenda"
          className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1"
        >
          {days.map((dateStr, idx) => {
            const { weekday, dayNum, full } = formatDayButton(dateStr);
            const isSelected = dateStr === activeDate;
            const isToday = dateStr === todayStr;
            const count = countsByDay.get(dateStr) ?? 0;

            return (
              <button
                key={dateStr}
                ref={(el) => {
                  buttonRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-label={`${full}, ${count} ${count === 1 ? 'consulta' : 'consultas'}`}
                onClick={() => setSelectedDate(dateStr)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`snap-start shrink-0 min-w-[64px] min-h-[56px] px-2.5 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isSelected
                    ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-600 dark:border-teal-600'
                    : isToday
                      ? 'bg-teal-50/70 border-teal-300 text-teal-900 dark:bg-teal-950/40 dark:border-teal-800 dark:text-teal-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-900/70 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span className="text-[11px] font-medium uppercase opacity-80">{weekday}</span>
                <span className="text-sm font-bold tabular-nums">{dayNum}</span>
                <span
                  className={`text-[11px] font-semibold tabular-nums px-1.5 rounded-full ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : count > 0
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/70 dark:text-teal-200'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollStripBy(220)}
          aria-label="Rolar datas para a direita"
          className="shrink-0 w-9 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Lista do dia selecionado */}
      {dayAppointments.length === 0 ? (
        <div className="h-[270px] flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <CalendarDays className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Nenhuma consulta agendada para este dia
          </p>
          <Link
            href="/agenda"
            className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            + Nova consulta
          </Link>
        </div>
      ) : (
        <div className="max-h-[296px] overflow-y-auto pr-1 space-y-2">
          {dayAppointments.map((appt) => {
            const statusMeta = AGENDA_STATUS_META[appt.status];
            return (
              <div
                key={appt.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0 flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>{appt.horaConsulta}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {appt.pacienteNome}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {appt.dentistaNome}
                      {appt.procedimento ? ` · ${appt.procedimento}` : ''}
                    </p>
                  </div>
                </div>

                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${statusMeta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </WidgetCard>
  );
}
