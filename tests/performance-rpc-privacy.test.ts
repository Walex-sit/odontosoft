import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Database } from '../app/lib/database.types';

const mockRequireRole = vi.fn();

vi.mock('server-only', () => ({}));

vi.mock('@/app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

vi.mock('../app/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

import {
  fetchDentistPerformance,
  fetchExtratoComissoes,
} from '../app/actions/performance';

type RpcRow = Database['public']['Functions']['get_procedimentos_realizados_clinicos']['Returns'][number];

function createMockSupabase(
  rpcData: RpcRow[] = [],
  rpcError: Error | null = null,
  superAdminContextClinicaId: string | null = null
) {
  const rpc = vi.fn().mockImplementation((fnName: string) => {
    if (fnName === 'get_super_admin_context') {
      return Promise.resolve({
        data: superAdminContextClinicaId ? [{ clinica_id: superAdminContextClinicaId }] : [],
        error: null,
      });
    }
    if (fnName === 'get_pacientes_resumo_financeiro') {
      return Promise.resolve({
        data: [{ id: 'pac-1', nome: 'Maria Silva', created_at: new Date().toISOString() }],
        error: null,
      });
    }
    return Promise.resolve({ data: rpcData, error: rpcError });
  });
  const from = vi.fn((table: string) => {
    if (table === 'super_admin_clinic_contexts') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: superAdminContextClinicaId ? { clinica_id: superAdminContextClinicaId } : null,
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === 'procedimentos') {
      return {
        select: vi.fn().mockResolvedValue({
          data: [{ id: 'proc-1', nome: 'Restauração' }],
          error: null,
        }),
      };
    }
    if (table === 'pacientes') {
      return {
        select: vi.fn().mockResolvedValue({
          data: [{ id: 'pac-1', nome: 'Maria Silva' }],
          error: null,
        }),
      };
    }
    return {
      select: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
  });

  return { rpc, from };
}

describe('Performance RPC & Privacidade (get_procedimentos_realizados_clinicos)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Dentista consulta próprios procedimentos via RPC com sua clinica_id', async () => {
    const nowIso = new Date().toISOString();
    const mockSupabase = createMockSupabase([
      {
        id: 'pr-1',
        clinica_id: 'clinica-1',
        paciente_id: 'pac-1',
        dentista_id: 'dent-1',
        procedimento_id: 'proc-1',
        valor_cobrado: 300,
        comissao_gerada: 90,
        data_realizacao: nowIso,
        created_at: nowIso,
      },
    ]);

    mockRequireRole.mockResolvedValue({
      user: { id: 'dent-1' },
      profile: { id: 'dent-1', nome: 'Dr. João', role: 'dentista', clinica_id: 'clinica-1' },
      supabase: mockSupabase,
    });

    const res = await fetchDentistPerformance('dent-1', 30);

    expect(mockRequireRole).toHaveBeenCalledWith(['super_admin', 'admin_clinica', 'admin', 'dentista']);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_procedimentos_realizados_clinicos', {
      p_clinica_id: 'clinica-1',
    });
    expect(res.success).toBe(true);
    expect(res.data.totalComissoes).toBe(90);
    expect(res.data.procedimentos).toHaveLength(1);
    expect(res.data.procedimentos[0].paciente_id).toBe('pac-1');
  });

  it('2. Dentista não recebe procedimentos de terceiros', async () => {
    const nowIso = new Date().toISOString();
    const mockSupabase = createMockSupabase([
      {
        id: 'pr-2',
        clinica_id: 'clinica-1',
        paciente_id: 'pac-2',
        dentista_id: 'dent-2',
        procedimento_id: 'proc-1',
        valor_cobrado: 500,
        comissao_gerada: 150,
        data_realizacao: nowIso,
        created_at: nowIso,
      },
    ]);

    mockRequireRole.mockResolvedValue({
      user: { id: 'dent-1' },
      profile: { id: 'dent-1', nome: 'Dr. João', role: 'dentista', clinica_id: 'clinica-1' },
      supabase: mockSupabase,
    });

    const res = await fetchDentistPerformance('dent-1', 30);

    expect(res.success).toBe(true);
    expect(res.data.totalComissoes).toBe(0);
    expect(res.data.procedimentos).toHaveLength(0);
  });

  it('3. Administrador respeita o tenant (passa sua própria clinica_id para a RPC)', async () => {
    const nowIso = new Date().toISOString();
    const mockSupabase = createMockSupabase([
      {
        id: 'pr-3',
        clinica_id: 'clinica-admin',
        paciente_id: 'pac-1',
        dentista_id: 'dent-1',
        procedimento_id: 'proc-1',
        valor_cobrado: 400,
        comissao_gerada: 120,
        data_realizacao: nowIso,
        created_at: nowIso,
      },
    ]);

    mockRequireRole.mockResolvedValue({
      user: { id: 'admin-1' },
      profile: { id: 'admin-1', nome: 'Admin', role: 'admin_clinica', clinica_id: 'clinica-admin' },
      supabase: mockSupabase,
    });

    const res = await fetchExtratoComissoes('dent-1', 30);

    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_procedimentos_realizados_clinicos', {
      p_clinica_id: 'clinica-admin',
    });
    expect(res.success).toBe(true);
    expect(res.data.totalFaturado).toBe(400);
    expect(res.data.totalComissoes).toBe(120);
    expect(res.data.procedimentos[0].paciente_nome).toBe('Maria Silva');
  });

  it('4. Super Admin com clínica A selecionada acessa somente clínica A', async () => {
    const nowIso = new Date().toISOString();
    const mockSupabase = createMockSupabase(
      [
        {
          id: 'pr-a1',
          clinica_id: 'clinica-A',
          paciente_id: 'pac-1',
          dentista_id: 'dent-1',
          procedimento_id: 'proc-1',
          valor_cobrado: 250,
          comissao_gerada: 75,
          data_realizacao: nowIso,
          created_at: nowIso,
        },
      ],
      null,
      'clinica-A'
    );

    mockRequireRole.mockResolvedValue({
      user: { id: 'sa-1' },
      profile: { id: 'sa-1', nome: 'Super Admin', role: 'super_admin', clinica_id: null },
      supabase: mockSupabase,
    });

    const res = await fetchDentistPerformance('dent-1', 30);

    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_super_admin_context');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_procedimentos_realizados_clinicos', {
      p_clinica_id: 'clinica-A',
    });
    expect(res.success).toBe(true);
    expect(res.data.totalComissoes).toBe(75);
    expect(res.data.procedimentos).toHaveLength(1);
  });

  it('4b. Super Admin trocando para clínica B acessa somente clínica B', async () => {
    const nowIso = new Date().toISOString();
    const mockSupabase = createMockSupabase(
      [
        {
          id: 'pr-b1',
          clinica_id: 'clinica-B',
          paciente_id: 'pac-1',
          dentista_id: 'dent-1',
          procedimento_id: 'proc-1',
          valor_cobrado: 600,
          comissao_gerada: 180,
          data_realizacao: nowIso,
          created_at: nowIso,
        },
      ],
      null,
      'clinica-B'
    );

    mockRequireRole.mockResolvedValue({
      user: { id: 'sa-1' },
      profile: { id: 'sa-1', nome: 'Super Admin', role: 'super_admin', clinica_id: null },
      supabase: mockSupabase,
    });

    const res = await fetchExtratoComissoes('dent-1', 30);

    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_super_admin_context');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_procedimentos_realizados_clinicos', {
      p_clinica_id: 'clinica-B',
    });
    expect(mockSupabase.rpc).not.toHaveBeenCalledWith('get_procedimentos_realizados_clinicos', {
      p_clinica_id: 'clinica-A',
    });
    expect(res.success).toBe(true);
    expect(res.data.totalFaturado).toBe(600);
    expect(res.data.totalComissoes).toBe(180);
  });

  it('4c. Super Admin sem contexto ativo é bloqueado e nunca chama RPC com NULL', async () => {
    const mockSupabase = createMockSupabase([], null, null);

    mockRequireRole.mockResolvedValue({
      user: { id: 'sa-1' },
      profile: { id: 'sa-1', nome: 'Super Admin', role: 'super_admin', clinica_id: null },
      supabase: mockSupabase,
    });

    const resPerf = await fetchDentistPerformance('dent-1', 30);
    const resExt = await fetchExtratoComissoes('dent-1', 30);

    expect(resPerf.success).toBe(false);
    expect(resPerf.error).toContain('Contexto de clínica inválido');
    expect(resExt.success).toBe(false);
    expect(resExt.error).toContain('Contexto de clínica inválido');
    expect(mockSupabase.rpc).not.toHaveBeenCalledWith(
      'get_procedimentos_realizados_clinicos',
      expect.anything()
    );
  });

  it('5. Financeiro é bloqueado antes de chamar a RPC clínica', async () => {
    mockRequireRole.mockRejectedValue(
      new Error("Acesso negado: perfil 'financeiro' não tem permissão para esta operação.")
    );

    const resPerf = await fetchDentistPerformance('dent-1', 30);
    const resExt = await fetchExtratoComissoes('dent-1', 30);

    expect(resPerf.success).toBe(false);
    expect(resPerf.error).toContain('Acesso negado');
    expect(resExt.success).toBe(false);
    expect(resExt.error).toContain('Acesso negado');
  });

  it('6. Ausência de SELECT direto de paciente_id em app/actions/performance.ts', () => {
    const filePath = path.resolve(process.cwd(), 'app/actions/performance.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain("rpc('get_procedimentos_realizados_clinicos'");
    expect(content).not.toMatch(/\.from\(['"]procedimentos_realizados['"]\)[\s\S]{0,120}paciente_id/);
  });

  it('7. Tipagem correta da RPC em app/lib/database.types.ts', () => {
    type Args = Database['public']['Functions']['get_procedimentos_realizados_clinicos']['Args'];
    const validArgs: Args = { p_clinica_id: 'clinica-1' };
    expect(validArgs.p_clinica_id).toBe('clinica-1');
  });

  it('8. Recepção também é bloqueada antes de chamar a RPC clínica', async () => {
    mockRequireRole.mockRejectedValue(
      new Error("Acesso negado: perfil 'recepcao' não tem permissão para esta operação.")
    );

    const resPerf = await fetchDentistPerformance('dent-1', 30);
    const resExt = await fetchExtratoComissoes('dent-1', 30);

    expect(resPerf.success).toBe(false);
    expect(resPerf.error).toContain('Acesso negado');
    expect(resExt.success).toBe(false);
    expect(resExt.error).toContain('Acesso negado');
  });

  it('9. Migration da RPC exige super_admin_clinic_contexts para super_admin e get_my_clinica_id() para demais perfis', () => {
    const migrationPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20261206000002_rls_rbac_hardening_prontuarios_financeiro.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf-8');

    expect(sql).toContain("IF v_role = 'super_admin' THEN");
    expect(sql).toContain('FROM public.super_admin_clinic_contexts ctx');
    expect(sql).toContain('JOIN public.clinicas c ON c.id = ctx.clinica_id');
    expect(sql).toContain('WHERE ctx.user_id = auth.uid()');
    expect(sql).toContain('v_clinica_id := public.get_my_clinica_id();');
    expect(sql).toContain('IF v_clinica_id IS NULL THEN');
    expect(sql).toContain('IF p_clinica_id IS NULL THEN');
    expect(sql).toContain('IF p_clinica_id <> v_clinica_id THEN');
    expect(sql).not.toMatch(/p_clinica_id IS NULL OR pr\.clinica_id = p_clinica_id/);
    expect(sql).toContain('WHERE pr.clinica_id = v_clinica_id');
    expect(sql).toContain("v_role = 'dentista' AND pr.dentista_id = auth.uid()");
    expect(sql).toContain("v_role NOT IN ('super_admin', 'admin_clinica', 'admin', 'dentista')");
  });
});
