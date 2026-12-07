import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { checkServerAuthMock, resolveAuthorizedClinicIdMock } = vi.hoisted(() => ({
  checkServerAuthMock: vi.fn(),
  resolveAuthorizedClinicIdMock: vi.fn(),
}))

vi.mock('../app/lib/rbac', () => ({
  checkServerAuth: checkServerAuthMock,
}))

vi.mock('../app/lib/auth-guards', () => ({
  resolveAuthorizedClinicId: resolveAuthorizedClinicIdMock,
}))

import {
  exportAgendamentosRelatorio,
  exportPacientesRelatorio,
} from '../app/actions/relatorios'

describe('Migrations 20261207000001 e 20261207000007 — RPCs e RLS RBAC pacientes e agendamentos', () => {
  const rpcMigrationPath = resolve(
    process.cwd(),
    'supabase/migrations/20261207000001_rpc_resumo_financeiro_pacientes_agendamentos.sql'
  )
  const rlsMigrationPath = resolve(
    process.cwd(),
    'supabase/migrations_deferred/20261207000007_rls_rbac_hardening_pacientes_agendamentos.sql'
  )
  const rpcSql = readFileSync(rpcMigrationPath, 'utf8')
  const rlsSql = readFileSync(rlsMigrationPath, 'utf8')

  it('define políticas AS RESTRICTIVE para SELECT, INSERT, UPDATE e DELETE em pacientes na migration 20261207000007', () => {
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_pacientes_select"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_pacientes_insert"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_pacientes_update"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_pacientes_delete"')
    expect(rlsSql).toMatch(/ON public\.pacientes\s+AS RESTRICTIVE\s+FOR SELECT/i)
    expect(rlsSql).toMatch(/ON public\.pacientes\s+AS RESTRICTIVE\s+FOR DELETE/i)
    expect(rlsSql).not.toContain('CREATE OR REPLACE FUNCTION')
  })

  it('define políticas AS RESTRICTIVE para SELECT, INSERT, UPDATE e DELETE em agendamentos na migration 20261207000007', () => {
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_agendamentos_select"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_agendamentos_insert"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_agendamentos_update"')
    expect(rlsSql).toContain('CREATE POLICY "rbac_restrictive_agendamentos_delete"')
    expect(rlsSql).toMatch(/ON public\.agendamentos\s+AS RESTRICTIVE\s+FOR SELECT/i)
  })

  it('protege as RPCs SECURITY DEFINER com search_path fixo e REVOKE/GRANT restritos na migration 20261207000001 sem ativar RLS', () => {
    expect(rpcSql).toContain('CREATE OR REPLACE FUNCTION public.get_pacientes_resumo_financeiro')
    expect(rpcSql).toContain('CREATE OR REPLACE FUNCTION public.get_agendamentos_resumo_financeiro')
    expect(rpcSql).toContain('SECURITY DEFINER')
    expect(rpcSql).toContain("SET search_path TO ''")
    expect(rpcSql).toContain('REVOKE ALL ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) FROM PUBLIC')
    expect(rpcSql).toContain('REVOKE ALL ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) FROM anon')
    expect(rpcSql).toContain('GRANT EXECUTE ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) TO authenticated')
    expect(rpcSql).toContain('REVOKE ALL ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) FROM PUBLIC')
    expect(rpcSql).toContain('REVOKE ALL ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) FROM anon')
    expect(rpcSql).toContain('GRANT EXECUTE ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) TO authenticated')
    expect(rpcSql).not.toContain('CREATE POLICY')
  })
})

describe('Server Actions de exportação CSV (relatorios.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('bloqueia perfil financeiro ao tentar exportar relatório de pacientes', async () => {
    checkServerAuthMock.mockRejectedValue(
      new Error("Acesso negado: Perfil 'financeiro' sem permissão para esta operação.")
    )

    const res = await exportPacientesRelatorio('2026-12-01', '2026-12-07')
    expect(res.success).toBe(false)
    expect(res.error).toContain('Acesso negado')
    expect(res.data).toEqual([])
  })

  it('bloqueia perfil financeiro ao tentar exportar relatório de agendamentos', async () => {
    checkServerAuthMock.mockRejectedValue(
      new Error("Acesso negado: Perfil 'financeiro' sem permissão para esta operação.")
    )

    const res = await exportAgendamentosRelatorio('2026-12-01', '2026-12-07')
    expect(res.success).toBe(false)
    expect(res.error).toContain('Acesso negado')
    expect(res.data).toEqual([])
  })
})
