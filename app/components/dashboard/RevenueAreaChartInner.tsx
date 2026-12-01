'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyRevenuePoint } from '@/app/lib/dashboard-types';
import { formatCurrencyBRL } from '@/app/lib/dashboard-utils';

interface Props {
  data: DailyRevenuePoint[];
}

export default function RevenueAreaChartInner({ data }: Props) {
  return (
    <div className="h-[240px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="currentColor"
            className="text-xs text-slate-500 dark:text-slate-400"
            tickLine={false}
            axisLine={false}
            minTickGap={24}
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
            contentStyle={{
              backgroundColor: 'var(--dash-surface)',
              borderColor: 'var(--dash-border)',
              borderRadius: '12px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(value: unknown) => [
              formatCurrencyBRL(typeof value === 'number' ? value : Number(value ?? 0)),
              'Receita recebida',
            ]}
          />
          <Area
            type="monotone"
            dataKey="receita"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.14}
            animationDuration={220}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
