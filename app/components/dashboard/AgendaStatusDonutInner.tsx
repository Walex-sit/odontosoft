'use client';

import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { StatusDistributionItem } from '@/app/lib/dashboard-types';

interface Props {
  data: StatusDistributionItem[];
  total: number;
}

export default function AgendaStatusDonutInner({ data, total }: Props) {
  return (
    <div className="relative h-[180px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={52}
            outerRadius={76}
            paddingAngle={2}
            stroke="none"
            animationDuration={220}
          >
            {data.map((entry) => (
              <Cell key={entry.status} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--dash-surface)',
              borderColor: 'var(--dash-border)',
              borderRadius: '12px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
            formatter={(value: unknown, name: unknown) => [`${value} consultas`, String(name ?? '')]}
          />
        </PieChart>
      </ResponsiveContainer>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className="text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
          {total}
        </span>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          no período
        </span>
      </div>
    </div>
  );
}
