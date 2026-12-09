import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../app/lib/database.types';

const mockRequireActiveClinic = vi.fn();
const mockFetchReceitaRecebidaPeriodo = vi.fn();

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: () => mockRequireActiveClinic(),
}));

vi.mock('@/app/lib/financeiro-server', () => ({
  fetchReceitaRecebidaPeriodo: (...args: unknown[]) =>
    mockFetchReceitaRecebidaPeriodo(...args),
}));

import { fetchDashboardKpis } from '../app/actions/dashboard-kpis';

type TableRows = Record<string, Array<Record<string, unknown>>>;

function createSupabaseMock(tables: TableRows) {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const builder = {
        select() {
          return builder;
        },
        eq(col: string, val: unknown) {
          rows = rows.filter((r) => r[col] === val);
          return builder;
        },
        neq(col: string, val: unknown) {
          rows = rows.filter((r) => r[col] !== val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          rows = rows.filter((r) => vals.includes(r[col]));
          return builder;
        },
        gte(col: string, val: string) {
          rows = rows.filter((r) => String(r[col] ?? '') >= val);
          return builder;
        },
        gt(col: string, val: string) {
          rows = rows.filter((r) => String(r[col] ?? '') > val);
          return builder;
        },
        lte(col: string, val: string) {
          rows = rows.filter((r) => String(r[col] ?? '') <= val);
          return builder;
        },
        lt(col: string, val: string) {
          rows = rows.filter((r) => String(r[col] ?? '') < val);
          return builder;
        },
        not(col: string, op: string, val: unknown) {
          if (op === 'is' && val === null) {
            rows = rows.filter((r) => r[col] !== null && r[col] !== undefined);
          }
          return builder;
        },
        then(
          resolve: (value: { data: Array<Record<string, unknown>>; count: number; error: null }) => unknown,
        ) {
          return Promise.resolve(resolve({ data: rows, count: rows.length, error: null }));
        },
      };
      return builder;
    },
  };
}

function mockClinicContext(role: UserRole, tables: TableRows) {
  mockRequireActiveClinic.mockResolvedValue({
    user: { id: 'user-1', email: 'user@clinica.test' },
    profile: { id: 'user-1', role, clinica_id: 'clinica-123' },
    clinicaId: 'clinica-123',
    supabase: createSupabaseMock(tables),
  });
}

describe('fetchDashboardKpis - indicadores clínicos e contratos por papel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchReceitaRecebidaPeriodo.mockResolvedValue({
      receitaTotal: 0,
      receitasPagas: 0,
      procedimentos: 0,
    });
  });

  it('calcula comparecimento e pacientes novos para perfil admin no mês informado', async () => {
    mockClinicContext('admin', {
      receitas: [],
      agendamentos: [
        { id: 'a1', clinica_id: 'clinica-123', data_consulta: '2025-01-05', status: 'atendido' },
        { id: 'a2', clinica_id: 'clinica-123', data_consulta: '2025-01-06', status: 'agendado' },
        { id: 'a3', clinica_id: 'clinica-123', data_consulta: '2025-01-07', status: 'cancelado' },
      ],
      pacientes: [
        { id: 'p1', clinica_id: 'clinica-123', created_at: '2025-01-10T15:00:00.000Z' },
        { id: 'p2', clinica_id: 'clinica-123', created_at: '2025-01-15T15:00:00.000Z' },
      ],
    });

    const res = await fetchDashboardKpis(2025, 0);
    expect(res.success).toBe(true);
    expect(res.comparecimento?.atendidos).toBe(1);
    expect(res.comparecimento?.faltas).toBe(0);
    expect(res.comparecimento?.percentual).toBe(100);
    expect(res.pacientesNovos?.pacientesNovos).toBe(2);
  });

  it('retorna taxa null quando não há agendamentos elegíveis no período', async () => {
    mockClinicContext('recepcao', {
      agendamentos: [
        { id: 'a-cancel', clinica_id: 'clinica-123', data_consulta: '2025-01-05', status: 'cancelado' },
      ],
      pacientes: [],
    });

    const res = await fetchDashboardKpis(2025, 0);
    expect(res.success).toBe(true);
    expect(res.comparecimento?.percentual).toBeNull();
    expect(res.comparecimento?.atendidos).toBe(0);
    expect(res.comparecimento?.faltas).toBe(0);
    expect(res.receitaMes).toBeUndefined();
    expect(res.aReceber).toBeUndefined();
  });

  it('retorna indicadores financeiros como null para perfil dentista', async () => {
    mockClinicContext('dentista', {
      agendamentos: [],
      pacientes: [],
    });

    const res = await fetchDashboardKpis(2025, 0);
    expect(res.success).toBe(true);
    expect(res.receitaMes).toBeUndefined();
    expect(res.aReceber).toBeUndefined();
    expect(res.comparecimento).toBeDefined();
    expect(res.pacientesNovos).toBeDefined();
  });

  it('retorna indicadores clínicos como null para perfil financeiro', async () => {
    mockClinicContext('financeiro', {
      receitas: [],
    });

    const res = await fetchDashboardKpis(2025, 0);
    expect(res.success).toBe(true);
    expect(res.comparecimento).toBeUndefined();
    expect(res.pacientesNovos).toBeUndefined();
    expect(res.receitaMes).toBeDefined();
    expect(res.aReceber).toBeDefined();
  });
});
