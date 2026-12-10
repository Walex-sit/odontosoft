import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockFrom, mockSelect, mockEq } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockEq: vi.fn(),
}));

vi.mock('@/app/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    from: mockFrom,
  },
}));

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: vi.fn(),
}));

import { selectWithClinicScope } from '@/app/lib/dashboard-server-helpers';

describe('selectWithClinicScope — isolamento multi-tenant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('aplica .eq("clinica_id", clinicaId) e retorna dados quando clinicaId é válido', async () => {
    const rows = [{ id: '1', clinica_id: 'clinic-123' }];
    mockEq.mockReturnValue({ data: rows, error: null });
    mockSelect.mockReturnValue({ eq: mockEq });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await selectWithClinicScope<{ id: string }>(
      'pacientes',
      'id',
      'clinic-123',
      (q) => q
    );

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('pacientes');
    expect(mockSelect).toHaveBeenCalledWith('id');
    expect(mockEq).toHaveBeenCalledWith('clinica_id', 'clinic-123');
    expect(result).toEqual({ data: rows, error: null });
  });

  it('retorna erro controlado sem consultar o banco quando clinicaId é null', async () => {
    const result = await selectWithClinicScope('pacientes', 'id', null, (q) => q);

    expect(mockFrom).not.toHaveBeenCalled();
    expect(result.data).toEqual([]);
    expect(result.error).toBeTruthy();
  });

  it('retorna erro controlado sem consultar o banco quando clinicaId é vazio', async () => {
    const resultEmpty = await selectWithClinicScope('pacientes', 'id', '', (q) => q);
    const resultSpaces = await selectWithClinicScope('pacientes', 'id', '   ', (q) => q);

    expect(mockFrom).not.toHaveBeenCalled();
    expect(resultEmpty.data).toEqual([]);
    expect(resultEmpty.error).toBeTruthy();
    expect(resultSpaces.data).toEqual([]);
    expect(resultSpaces.error).toBeTruthy();
  });

  it('não executa segunda consulta sem filtro quando ocorre erro de coluna clinica_id', async () => {
    mockEq.mockReturnValue({
      data: null,
      error: { message: 'column clinica_id does not exist', code: '42703' },
    });
    mockSelect.mockReturnValue({ eq: mockEq });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await selectWithClinicScope('pacientes', 'id', 'clinic-123', (q) => q);

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockEq).toHaveBeenCalledTimes(1);
    expect(mockEq).toHaveBeenCalledWith('clinica_id', 'clinic-123');
    expect(result).toEqual({
      data: [],
      error: 'column clinica_id does not exist',
    });
  });
});
