'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DentistProductionItem } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL } from '@/app/lib/dashboard-utils';

interface Props {
  data: DentistProductionItem[];
}

export default function DentistProductionChartInner({ data }: Props) {
  return (
    <div className="h-[240px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="nome"
            stroke="currentColor"
            className="text-xs text-slate-500 dark:text-slate-400"
            tickLine={false}
            axisLine={false}
            tickFormatter={(name: string) =>
              name.length > 12 ? `${name.slice(0, 11)}…` : name
            }
          />
          <YAxis
            stroke="currentColor"
            className="text-xs text-slate-500 dark:text-slate-400"
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) =>
              v >= 1000 ? `R$${Math.round(v / 1000)}k` : `R$${v}`
            }
          />
          <Tooltip
            cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
            contentStyle={{
              backgroundColor: 'var(--dash-surface)',
              borderColor: 'var(--dash-border)',
              borderRadius: '12px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(value: unknown, name: unknown) => [
              formatCurrencyBRL(typeof value === 'number' ? value : Number(value ?? 0)),
              String(name ?? ''),
            ]}
          />
          <Legend
            wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
            iconType="circle"
            iconSize={8}
          />
          <Bar
            dataKey="producao"
            name="Produção"
            fill="var(--chart-1)"
            radius={[6, 6, 0, 0]}
            maxBarSize={26}
            animationDuration={220}
          />
          <Bar
            dataKey="comissao"
            name="Comissão gerada"
            fill="var(--chart-2)"
            radius={[6, 6, 0, 0]}
            maxBarSize={26}
            animationDuration={220}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
