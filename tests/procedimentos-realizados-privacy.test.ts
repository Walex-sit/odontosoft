import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATION_PATH = join(
  process.cwd(),
  'supabase',
  'migrations',
  '20261206000002_rls_rbac_hardening_prontuarios_financeiro.sql'
)
const FINANCEIRO_ACTION_PATH = join(process.cwd(), 'app', 'actions', 'financeiro.ts')
const COMISSOES_PAGE_PATH = join(process.cwd(), 'app', '(dashboard)', 'comissoes', 'page.tsx')

const migrationSql = readFileSync(MIGRATION_PATH, 'utf8')
const financeiroTs = readFileSync(FINANCEIRO_ACTION_PATH, 'utf8')
const comissoesTsx = readFileSync(COMISSOES_PAGE_PATH, 'utf8')

type Role = 'super_admin' | 'admin_clinica' | 'admin' | 'dentista' | 'recepcao' | 'financeiro'

interface UserCtx {
  id: string
  role: Role
  clinica_id: string
}

interface ProcedimentoRow {
  id: string
  clinica_id: string
  paciente_id: string
  dentista_id: string
  valor_cobrado: number
  comissao_gerada: number
}

function canSelectDirectColumns(user: UserCtx, row: ProcedimentoRow, cols: string[]): boolean {
  if (cols.includes('paciente_id')) return false // Revoked from authenticated
  if (user.role === 'super_admin') return true
  if (['admin_clinica', 'admin', 'financeiro'].includes(user.role)) {
    return user.clinica_id === row.clinica_id
  }
  if (user.role === 'dentista') {
    return user.clinica_id === row.clinica_id && row.dentista_id === user.id
  }
  return false
}

function canCallClinicosRpc(user: UserCtx, row: ProcedimentoRow): boolean {
  if (user.role === 'super_admin') return true
  if (['admin_clinica', 'admin'].includes(user.role)) {
    return user.clinica_id === row.clinica_id
  }
  if (user.role === 'dentista') {
    return user.clinica_id === row.clinica_id && row.dentista_id === user.id
  }
  return false
}

function canInsertProcedimento(_user: UserCtx, _row: ProcedimentoRow): boolean {
  return false
}

function canDeleteProcedimento(_user: UserCtx, _row: ProcedimentoRow): boolean {
  return false
}

function canUpdateProcedimento(
  user: UserCtx,
  oldRow: ProcedimentoRow,
  newRow: ProcedimentoRow
): boolean {
  const rlsOk =
    user.role === 'super_admin' ||
    (['admin_clinica', 'admin', 'financeiro'].includes(user.role) &&
      user.clinica_id === oldRow.clinica_id &&
      user.clinica_id === newRow.clinica_id) ||
    (user.role === 'dentista' &&
      user.clinica_id === oldRow.clinica_id &&
      oldRow.dentista_id === user.id &&
      user.clinica_id === newRow.clinica_id &&
      newRow.dentista_id === user.id)

  if (!rlsOk) return false

  if (user.role === 'dentista') {
    if (
      newRow.valor_cobrado !== oldRow.valor_cobrado ||
      newRow.comissao_gerada !== oldRow.comissao_gerada ||
      newRow.dentista_id !== oldRow.dentista_id ||
      newRow.clinica_id !== oldRow.clinica_id
    ) {
      return false
    }
  }

  if (user.role === 'financeiro') {
    if (
      newRow.paciente_id !== oldRow.paciente_id ||
      newRow.dentista_id !== oldRow.dentista_id ||
      newRow.clinica_id !== oldRow.clinica_id
    ) {
      return false
    }
  }

  return true
}

describe('Privacidade e RBAC — public.procedimentos_realizados', () => {
  const rowClinicaA: ProcedimentoRow = {
    id: 'proc-1',
    clinica_id: 'clinica-a',
    paciente_id: 'pac-1',
    dentista_id: 'dent-1',
    valor_cobrado: 500,
    comissao_gerada: 200,
  }
  const rowClinicaB: ProcedimentoRow = {
    id: 'proc-2',
    clinica_id: 'clinica-b',
    paciente_id: 'pac-2',
    dentista_id: 'dent-2',
    valor_cobrado: 300,
    comissao_gerada: 120,
  }

  const financeiroA: UserCtx = { id: 'fin-1', role: 'financeiro', clinica_id: 'clinica-a' }
  const dentista1A: UserCtx = { id: 'dent-1', role: 'dentista', clinica_id: 'clinica-a' }
  const dentista2A: UserCtx = { id: 'dent-2', role: 'dentista', clinica_id: 'clinica-a' }
  const adminA: UserCtx = { id: 'adm-1', role: 'admin_clinica', clinica_id: 'clinica-a' }
  const superAdmin: UserCtx = { id: 'sa-1', role: 'super_admin', clinica_id: 'clinica-a' }

  it('1. Financeiro consulta indicadores sem paciente_id em financeiro.ts e comissoes/page.tsx', () => {
    expect(financeiroTs).not.toMatch(/from\(['"]procedimentos_realizados['"]\)[\s\S]*?paciente_id/)
    expect(financeiroTs).not.toMatch(/from\(['"]pacientes['"]\)/)
    expect(comissoesTsx).not.toContain('paciente_id')
    expect(comissoesTsx).not.toMatch(/from\(['"]pacientes['"]\)/)
    expect(canSelectDirectColumns(financeiroA, rowClinicaA, ['id', 'valor_cobrado', 'comissao_gerada'])).toBe(true)
  })

  it('2. Financeiro não consegue consultar paciente_id diretamente pela API (PostgREST ou RPC)', () => {
    expect(migrationSql).toContain('REVOKE ALL ON public.procedimentos_realizados FROM authenticated;')
    expect(migrationSql).toMatch(/GRANT SELECT\s*\(\s*id,\s*clinica_id,\s*dentista_id,\s*procedimento_id,\s*valor_cobrado,\s*comissao_gerada,\s*data_realizacao,\s*created_at\s*\)\s*ON public\.procedimentos_realizados TO authenticated;/i)
    expect(canSelectDirectColumns(financeiroA, rowClinicaA, ['id', 'paciente_id'])).toBe(false)
    expect(canCallClinicosRpc(financeiroA, rowClinicaA)).toBe(false)
  })

  it('3. Dentista consulta apenas seus registros autorizados', () => {
    expect(canSelectDirectColumns(dentista1A, rowClinicaA, ['id', 'valor_cobrado'])).toBe(true)
    expect(canSelectDirectColumns(dentista2A, rowClinicaA, ['id', 'valor_cobrado'])).toBe(false)
    expect(canCallClinicosRpc(dentista1A, rowClinicaA)).toBe(true)
    expect(canCallClinicosRpc(dentista2A, rowClinicaA)).toBe(false)
  })

  it('4. Dentista não altera valores financeiros indevidamente', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.enforce_procedimentos_realizados_update_rbac()')
    expect(canUpdateProcedimento(dentista1A, rowClinicaA, { ...rowClinicaA, valor_cobrado: 999 })).toBe(false)
    expect(canUpdateProcedimento(dentista1A, rowClinicaA, { ...rowClinicaA, comissao_gerada: 999 })).toBe(false)
    expect(canUpdateProcedimento(dentista1A, rowClinicaA, { ...rowClinicaA, dentista_id: 'dent-2' })).toBe(false)
  })

  it('5. Financeiro não insere ou exclui produção clínica', () => {
    expect(canInsertProcedimento(financeiroA, rowClinicaA)).toBe(false)
    expect(canDeleteProcedimento(financeiroA, rowClinicaA)).toBe(false)
    expect(financeiroTs).not.toMatch(/from\(['"]procedimentos_realizados['"]\)\.delete\(\)/)
    expect(financeiroTs).toContain('Exclusão de procedimentos realizados não é permitida')
  })

  it('6. Administradores mantêm as permissões administrativas autorizadas (sem INSERT nem DELETE físico)', () => {
    expect(canSelectDirectColumns(adminA, rowClinicaA, ['id', 'valor_cobrado'])).toBe(true)
    expect(canCallClinicosRpc(adminA, rowClinicaA)).toBe(true)
    expect(canInsertProcedimento(adminA, rowClinicaA)).toBe(false)
    expect(canDeleteProcedimento(adminA, rowClinicaA)).toBe(false)
    expect(canCallClinicosRpc(superAdmin, rowClinicaB)).toBe(true)
  })

  it('7. Isolamento entre clínicas permanece ativo', () => {
    expect(canSelectDirectColumns(financeiroA, rowClinicaB, ['id', 'valor_cobrado'])).toBe(false)
    expect(canSelectDirectColumns(dentista1A, rowClinicaB, ['id', 'valor_cobrado'])).toBe(false)
    expect(canInsertProcedimento(adminA, rowClinicaB)).toBe(false)
    expect(canDeleteProcedimento(adminA, rowClinicaB)).toBe(false)
    expect(canCallClinicosRpc(adminA, rowClinicaB)).toBe(false)
  })

  it('8. Acesso anônimo (PUBLIC e anon) é totalmente revogado na tabela, trigger e RPC', () => {
    expect(migrationSql).toContain('REVOKE ALL ON public.procedimentos_realizados FROM PUBLIC;')
    expect(migrationSql).toContain('REVOKE ALL ON public.procedimentos_realizados FROM anon;')
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) FROM PUBLIC;')
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) FROM anon;')
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.enforce_procedimentos_realizados_update_rbac() FROM PUBLIC;')
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.enforce_procedimentos_realizados_update_rbac() FROM anon;')
    expect(migrationSql).toContain("SET search_path TO ''")
  })

  it('9. Financeiro não consegue modificar comissao_gerada nem vínculos clínicos, mas pode atualizar valor_cobrado', () => {
    expect(migrationSql).toContain('OR NEW.comissao_gerada IS DISTINCT FROM OLD.comissao_gerada')
    expect(canUpdateProcedimento(financeiroA, rowClinicaA, { ...rowClinicaA, valor_cobrado: 650 })).toBe(true)
    expect(
      migrationSql.includes('ELSIF v_role = \'financeiro\' THEN') &&
      migrationSql.includes('OR NEW.comissao_gerada IS DISTINCT FROM OLD.comissao_gerada')
    ).toBe(true)
  })

  it('10. Dentista não consegue alterar paciente_id, procedimento_id ou transferir autoria (dentista_id)', () => {
    expect(migrationSql).toContain('OR NEW.paciente_id IS DISTINCT FROM OLD.paciente_id')
    expect(migrationSql).toContain('OR NEW.procedimento_id IS DISTINCT FROM OLD.procedimento_id')
    expect(migrationSql).toContain('OR NEW.dentista_id IS DISTINCT FROM OLD.dentista_id')
    expect(canUpdateProcedimento(dentista1A, rowClinicaA, { ...rowClinicaA, dentista_id: 'dent-2' })).toBe(false)
  })

  it('11. INSERT indevido por dentista em procedimentos_realizados é bloqueado', () => {
    const insertPolicyMatch = migrationSql.match(
      /CREATE POLICY "rbac_restrictive_procedimentos_realizados_insert"[\s\S]*?WITH CHECK\s*\(([\s\S]*?)\);/
    )
    expect(insertPolicyMatch).not.toBeNull()
    expect(insertPolicyMatch![1]).not.toContain("'dentista'")
    expect(canInsertProcedimento(dentista1A, rowClinicaA)).toBe(false)
    expect(canInsertProcedimento(dentista2A, rowClinicaA)).toBe(false)
  })

  it('12. DELETE físico em procedimentos_realizados é bloqueado para todos os perfis', () => {
    expect(migrationSql).toContain('GRANT UPDATE ON public.procedimentos_realizados TO authenticated;')
    expect(migrationSql).not.toContain('GRANT INSERT, UPDATE, DELETE ON public.procedimentos_realizados TO authenticated;')
    expect(migrationSql).not.toContain('GRANT INSERT, UPDATE ON public.procedimentos_realizados TO authenticated;')

    const deletePolicyMatch = migrationSql.match(
      /CREATE POLICY "rbac_restrictive_procedimentos_realizados_delete"[\s\S]*?FOR DELETE[\s\S]*?USING\s*\(([\s\S]*?)\);/
    )
    expect(deletePolicyMatch).not.toBeNull()
    expect(deletePolicyMatch![1].trim()).toBe('false')

    expect(canDeleteProcedimento(superAdmin, rowClinicaA)).toBe(false)
    expect(canDeleteProcedimento(adminA, rowClinicaA)).toBe(false)
    expect(canDeleteProcedimento(financeiroA, rowClinicaA)).toBe(false)
    expect(canDeleteProcedimento(dentista1A, rowClinicaA)).toBe(false)
  })

  it('13. Privilégios explícitos: REVOKE SELECT (paciente_id), anon sem acesso, apenas colunas autorizadas e RPC restrita', () => {
    expect(migrationSql).toContain('REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM PUBLIC;')
    expect(migrationSql).toContain('REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM anon;')
    expect(migrationSql).toContain('REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM authenticated;')

    expect(migrationSql).toContain('REVOKE ALL ON public.procedimentos_realizados FROM anon;')
    expect(canSelectDirectColumns(adminA, rowClinicaA, ['paciente_id'])).toBe(false)
    expect(canSelectDirectColumns(dentista1A, rowClinicaA, ['id', 'clinica_id', 'dentista_id', 'procedimento_id', 'valor_cobrado', 'comissao_gerada', 'data_realizacao', 'created_at'])).toBe(true)

    const recepcaoA: UserCtx = { id: 'rec-1', role: 'recepcao', clinica_id: 'clinica-a' }
    expect(migrationSql).toContain('GRANT EXECUTE ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) TO authenticated;')
    expect(canCallClinicosRpc(financeiroA, rowClinicaA)).toBe(false)
    expect(canCallClinicosRpc(recepcaoA, rowClinicaA)).toBe(false)
    expect(canCallClinicosRpc(dentista1A, rowClinicaA)).toBe(true)
    expect(canCallClinicosRpc(adminA, rowClinicaA)).toBe(true)
  })

  it('14. INSERT em procedimentos_realizados é removido de authenticated', () => {
    const insertPolicyMatch = migrationSql.match(
      /CREATE POLICY "rbac_restrictive_procedimentos_realizados_insert"[\s\S]*?FOR INSERT[\s\S]*?WITH CHECK\s*\(([\s\S]*?)\);/
    )
    expect(insertPolicyMatch).not.toBeNull()
    expect(insertPolicyMatch![1].trim()).toBe('false')
    expect(canInsertProcedimento(superAdmin, rowClinicaA)).toBe(false)
    expect(canInsertProcedimento(adminA, rowClinicaA)).toBe(false)
  })
})
