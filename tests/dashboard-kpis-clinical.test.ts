import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveClinicContext, DashboardRole } from '../app/lib/dashboard-types';

const mockRequireDashboardClinic = vi.fn<() => Promise<ActiveClinicContext>>();
const mockSelectWithClinicScope = vi.fn();

vi.mock('@/app/lib/dashboard-server-helpers', () => ({
  requireDashboardClinic: () => mockRequireDashboardClinic(),
  selectWithClinicScope: (...args: unknown[]) => mockSelectWithClinicScope(...args),
  canViewFinancialWidgets: (role: DashboardRole) =>
    role === 'admin' || role === 'admin_clinica' || role === 'super_admin' || role === 'financeiro',
  canViewClinicalWidgets: (role: DashboardRole) =>
    role === 'admin' ||
    role === 'admin_clinica' ||
    role === 'super_admin' ||
    role === 'dentista' ||
    role === 'recepcao',
}));

vi.mock('@/app/lib/dashboard-utils', async () => await import('../app/lib/dashboard-utils'));
vi.mock('@/app/lib/date-sao-paulo', async () => await import('../app/lib/date-sao-paulo'));
vi.mock('@/app/lib/agenda-status', async () => await import('../app/lib/agenda-status'));

import { fetchDashboardKpis } from '../app/actions/dashboard-kpis';

function createQuerySpy() {
  const eqCalls: Array<[string, unknown]> = [];
  const query = {
    eq(col: string, val: unknown) {
      eqCalls.push([col, val]);
      return query;
    },
    gte() {
      return query;
    },
    lte() {
      return query;
    },
  };
  return { query, eqCalls };
}

describe('fetchDashboardKpis - indicadores clínicos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('conta procedimentos realizados e prontuários (excluindo cancelados) com variação vs período anterior', async () => {
    mockRequireDashboardClinic.mockResolvedValue({
      userId: 'admin-1',
      operadorNome: 'Admin',
      role: 'admin',
      clinicaId: 'clinica-123',
      clinicaNome: 'Clínica Teste',
      isSuperAdminContext: false,
    });

    const procCalls: number[] = [];
    const prontCalls: number[] = [];

    mockSelectWithClinicScope.mockImplementation(
      async (table: string, _cols: string, clinicaId: string | null, applyFilters: (q: unknown) => unknown) => {
        expect(clinicaId).toBe('clinica-123');
        const { query, eqCalls } = createQuerySpy();
        applyFilters(query);

        if (table === 'procedimentos_realizados') {
          expect(eqCalls.some(([col]) => col === 'dentista_id')).toBe(false);
          procCalls.push(1);
          if (procCalls.length === 1) {
            return { data: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }], error: null };
          }
          return { data: [{ id: 'p0' }, { id: 'p00' }], error: null };
        }

        if (table === 'prontuarios') {
          expect(eqCalls.some(([col]) => col === 'dentista_id')).toBe(false);
          prontCalls.push(1);
          if (prontCalls.length === 1) {
            return {
              data: [
                { id: 'pr1', status: 'registrada' },
                { id: 'pr2', status: 'retificada' },
                { id: 'pr3', status: 'cancelada' },
              ],
              error: null,
            };
          }
          return {
            data: [
              { id: 'pr0', status: 'registrada' },
              { id: 'pr01', status: 'registrada' },
              { id: 'pr02', status: 'registrada' },
              { id: 'pr03', status: 'registrada' },
            ],
            error: null,
          };
        }

        return { data: [], error: null };
      }
    );

    const res = await fetchDashboardKpis('30d');
    expect(res.success).toBe(true);
    expect(res.data?.context.clinicaId).toBe('clinica-123');

    // 3 procedimentos atuais vs 2 anteriores = +50%
    expect(res.data?.procedimentosRealizados).toEqual({
      value: 3,
      previousValue: 2,
      deltaPercent: 50,
    });

    // 2 prontuários válidos atuais (1 cancelado excluído) vs 4 anteriores = -50%
    expect(res.data?.prontuariosRegistrados).toEqual({
      value: 2,
      previousValue: 4,
      deltaPercent: -50,
    });
  });

  it('retorna deltaPercent null quando período anterior não possui registros (zero)', async () => {
    mockRequireDashboardClinic.mockResolvedValue({
      userId: 'recep-1',
      operadorNome: 'Recepção',
      role: 'recepcao',
      clinicaId: 'clinica-abc',
      clinicaNome: 'Clínica ABC',
      isSuperAdminContext: false,
    });

    const procCalls: number[] = [];
    const prontCalls: number[] = [];

    mockSelectWithClinicScope.mockImplementation(async (table: string) => {
      if (table === 'procedimentos_realizados') {
        procCalls.push(1);
        return procCalls.length === 1
          ? { data: [{ id: 'p1' }], error: null }
          : { data: [], error: null };
      }
      if (table === 'prontuarios') {
        prontCalls.push(1);
        return prontCalls.length === 1
          ? { data: [], error: null }
          : { data: [{ id: 'pr-cancel', status: 'cancelada' }], error: null };
      }
      return { data: [], error: null };
    });

    const res = await fetchDashboardKpis('7d');
    expect(res.success).toBe(true);
    expect(res.data?.procedimentosRealizados).toEqual({
      value: 1,
      previousValue: 0,
      deltaPercent: null,
    });
    expect(res.data?.prontuariosRegistrados).toEqual({
      value: 0,
      previousValue: 0,
      deltaPercent: null,
    });
  });

  it('restringe dentista a visualizar somente seus próprios registros clínicos', async () => {
    mockRequireDashboardClinic.mockResolvedValue({
      userId: 'dentista-99',
      operadorNome: 'Dra. Ana',
      role: 'dentista',
      clinicaId: 'clinica-123',
      clinicaNome: 'Clínica Teste',
      isSuperAdminContext: false,
    });

    const dentistScopedTables: string[] = [];

    mockSelectWithClinicScope.mockImplementation(
      async (table: string, _cols: string, _clinicaId: string | null, applyFilters: (q: unknown) => unknown) => {
        const { query, eqCalls } = createQuerySpy();
        applyFilters(query);

        if (table === 'procedimentos_realizados' || table === 'prontuarios' || table === 'agendamentos') {
          expect(eqCalls).toContainEqual(['dentista_id', 'dentista-99']);
          dentistScopedTables.push(table);
        }

        return { data: [], error: null };
      }
    );

    const res = await fetchDashboardKpis('30d');
    expect(res.success).toBe(true);
    expect(dentistScopedTables).toContain('procedimentos_realizados');
    expect(dentistScopedTables).toContain('prontuarios');
    expect(dentistScopedTables).toContain('agendamentos');
    expect(res.data?.receitaRecebida).toBeNull();
    expect(res.data?.pacientesNovos).toBeNull();
  });

  it('retorna indicadores clínicos como null para perfil financeiro', async () => {
    mockRequireDashboardClinic.mockResolvedValue({
      userId: 'fin-1',
      operadorNome: 'Financeiro',
      role: 'financeiro',
      clinicaId: 'clinica-123',
      clinicaNome: 'Clínica Teste',
      isSuperAdminContext: false,
    });

    mockSelectWithClinicScope.mockResolvedValue({ data: [], error: null });

    const res = await fetchDashboardKpis('30d');
    expect(res.success).toBe(true);
    expect(res.data?.comparecimento).toBeNull();
    expect(res.data?.procedimentosRealizados).toBeNull();
    expect(res.data?.prontuariosRegistrados).toBeNull();
  });
});
