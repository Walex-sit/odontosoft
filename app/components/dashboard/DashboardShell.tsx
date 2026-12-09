'use client';

import React from 'react';

interface DashboardShellProps {
  isSuperAdminContext?: boolean;
  clinicaNome?: string;
  children: React.ReactNode;
}

export function DashboardShell({
  children,
}: DashboardShellProps) {
  return (
    <div className="flex-1 w-full overflow-y-auto overflow-x-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <div className="max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5">
          {children}
        </div>
      </div>
    </div>
  );
}
