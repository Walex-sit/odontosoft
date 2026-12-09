import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ─── 1. Composição modular em overview/page.tsx ─────────────────────────────
describe('Dashboard Modular — Composição e Componentes', () => {
  const overviewPath = path.resolve(process.cwd(), 'app/(dashboard)/overview/page.tsx');
  const overviewSource = fs.readFileSync(overviewPath, 'utf8');

  const expectedComponents = [
    'DashboardShell',
    'DashboardHeader',
    'KpiGrid',
    'AttentionAlertsCard',
    'AgendaStatusAndPatientsCard',
    'RevenueAreaChart',
    'DentistProductionChart',
    'ReceitaDespesaChart',
    'PlanUsageAndOnboardingCard',
  ];

  it.each(expectedComponents)('overview/page.tsx utiliza o componente modular %s', (comp) => {
    expect(overviewSource).toContain(comp);
    const compPath = path.resolve(process.cwd(), `app/components/dashboard/${comp}.tsx`);
    expect(fs.existsSync(compPath)).toBe(true);
  });

  it('overview/page.tsx utiliza useDataCache com updatedAt, isRevalidating e refresh', () => {
    expect(overviewSource).toContain('useDataCache');
    expect(overviewSource).toContain('updatedAt');
    expect(overviewSource).toContain('isRevalidating');
    expect(overviewSource).toContain('refresh');
  });
});

// ─── 2. RBAC & Separação Financeira (cca931d) nas Actions Modulares ─────────
describe('Dashboard Modular — RBAC, Multi-tenant e Separação Financeira', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('fetchModularDashboardKpis oculta receitaRecebida e aReceber para dentista', async () => {
    vi.doMock('@/app/lib/dashboard-server-helpers', () => ({
      canViewClinicalWidgets: (role: string) => ['admin', 'admin_clinica', 'super_admin', 'dentista'].includes(role),
      canViewFinancialWidgets: (role: string) => ['admin', 'admin_clinica', 'super_admin', 'financeiro'].includes(role),
      requireDashboardClinic: async () => ({
        userId: 'u-dent',
        operadorNome: 'Dr. Teste',
        role: 'dentista',
        clinicaId: 'cli-1',
        clinicaNome: 'Clínica Teste',
        isSuperAdminContext: false,
      }),
      selectWithClinicScope: async () => ({ data: [], error: null }),
    }));

    const { fetchModularDashboardKpis } = await import('@/app/actions/dashboard-kpis');
    const res = await fetchModularDashboardKpis('30d');

    expect(res.success).toBe(true);
    expect(res.data?.receitaRecebida).toBeNull();
    expect(res.data?.aReceber).toBeNull();
    expect(res.data?.procedimentosRealizados).not.toBeNull();
  });

  it('fetchModularDashboardKpis separa receitaRecebida (receitas pagas) de procedimentosRealizados', async () => {
    const queriedTables: string[] = [];
    vi.doMock('@/app/lib/dashboard-server-helpers', () => ({
      canViewClinicalWidgets: () => true,
      canViewFinancialWidgets: () => true,
      requireDashboardClinic: async () => ({
        userId: 'u-admin',
        operadorNome: 'Admin Teste',
        role: 'admin_clinica',
        clinicaId: 'cli-1',
        clinicaNome: 'Clínica Teste',
        isSuperAdminContext: false,
      }),
      selectWithClinicScope: async (table: string) => {
        queriedTables.push(table);
        if (table === 'receitas') {
          return {
            data: [
              { valor: 500, status: 'pago', created_at: '2026-12-01T12:00:00Z' },
              { valor: 300, status: 'pendente', created_at: '2026-12-02T12:00:00Z' },
            ],
            error: null,
          };
        }
        if (table === 'procedimentos_realizados') {
          return { data: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }], error: null };
        }
        return { data: [], error: null };
      },
    }));

    const { fetchModularDashboardKpis } = await import('@/app/actions/dashboard-kpis');
    const res = await fetchModularDashboardKpis('30d');

    expect(res.success).toBe(true);
    expect(res.data?.receitaRecebida?.value).toBe(500);
    expect(res.data?.aReceber).toBe(300);
    expect(res.data?.procedimentosRealizados?.value).toBe(3);
    expect(queriedTables).toContain('receitas');
    expect(queriedTables).toContain('procedimentos_realizados');
  });

  it('fetchModularReceitaDespesa6Meses bloqueia perfil sem permissão financeira', async () => {
    vi.doMock('@/app/lib/dashboard-server-helpers', () => ({
      canViewFinancialWidgets: () => false,
      requireDashboardClinic: async () => ({
        userId: 'u-rec',
        operadorNome: 'Recepção',
        role: 'recepcao',
        clinicaId: 'cli-1',
        clinicaNome: 'Clínica Teste',
        isSuperAdminContext: false,
      }),
      selectWithClinicScope: async () => ({ data: [], error: null }),
    }));

    const { fetchModularReceitaDespesa6Meses } = await import('@/app/actions/dashboard-receita-despesa');
    const res = await fetchModularReceitaDespesa6Meses();

    expect(res.success).toBe(false);
    expect(res.error).toContain('Acesso negado');
  });
});
