import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATION_PATH = join(
  process.cwd(),
  'supabase',
  'migrations',
  '20261206000002_rls_rbac_hardening_prontuarios_financeiro.sql'
)

const migrationSql = readFileSync(MIGRATION_PATH, 'utf8')

type Role = 'super_admin' | 'admin_clinica' | 'admin' | 'dentista' | 'recepcao' | 'financeiro'

interface UserCtx {
  id: string
  role: Role
  clinica_id: string
  active_clinica_id?: string
}

interface ProntuarioRow {
  id: string
  clinica_id: string
  dentista_id: string
  finalizado: boolean
}

interface ReceitaRow {
  id: string
  clinica_id: string
}

interface ProcedimentoRealizadoRow {
  id: string
  clinica_id: string
  dentista_id: string
  paciente_id?: string
  procedimento_id?: string
  valor_cobrado?: number
  comissao_gerada?: number
  data_realizacao?: string
}

function getEffectiveClinicaId(user: UserCtx): string | null {
  if (user.role === 'super_admin') {
    return user.active_clinica_id ?? null
  }
  return user.clinica_id
}

function canUpdateProntuario(
  user: UserCtx,
  oldRow: ProntuarioRow,
  newRow: ProntuarioRow
): boolean {
  const effectiveClinica = getEffectiveClinicaId(user)
  const permissiveUsing = oldRow.finalizado === false && oldRow.clinica_id === effectiveClinica
  const permissiveWithCheck = newRow.clinica_id === effectiveClinica
  if (!permissiveUsing || !permissiveWithCheck) return false

  const checkRestrictive = (row: ProntuarioRow) => {
    if (user.role === 'super_admin') return true
    if (['admin_clinica', 'admin'].includes(user.role)) {
      return user.clinica_id === row.clinica_id
    }
    if (user.role === 'dentista') {
      return user.clinica_id === row.clinica_id && row.dentista_id === user.id
    }
    return false
  }

  return oldRow.finalizado === false && checkRestrictive(oldRow) && checkRestrictive(newRow)
}

function canInsertReceita(user: UserCtx, row: ReceitaRow): boolean {
  const effectiveClinica = getEffectiveClinicaId(user)
  const allowedRoles: Role[] = ['super_admin', 'admin_clinica', 'admin', 'financeiro']
  return row.clinica_id === effectiveClinica && allowedRoles.includes(user.role)
}

function canDeleteProntuario(_user: UserCtx, _row: ProntuarioRow): boolean {
  return false
}

function canSelectProcedimentoRealizado(user: UserCtx, row: ProcedimentoRealizadoRow): boolean {
  if (user.role === 'super_admin') {
    const activeClinica = getEffectiveClinicaId(user)
    return activeClinica !== null && row.clinica_id === activeClinica
  }
  if (['admin_clinica', 'admin', 'financeiro'].includes(user.role)) {
    return user.clinica_id === row.clinica_id
  }
  if (user.role === 'dentista') {
    return user.clinica_id === row.clinica_id && row.dentista_id === user.id
  }
  return false
}

function canInsertProcedimentoRealizado(_user: UserCtx, _row: ProcedimentoRealizadoRow): boolean {
  return false
}

function canUpdateProcedimentoRealizado(
  user: UserCtx,
  oldRow: ProcedimentoRealizadoRow,
  newRow: ProcedimentoRealizadoRow
): boolean {
  if (user.role === 'super_admin') {
    const activeClinica = getEffectiveClinicaId(user)
    return activeClinica !== null && oldRow.clinica_id === activeClinica && newRow.clinica_id === activeClinica
  }
  if (['admin_clinica', 'admin'].includes(user.role)) {
    return user.clinica_id === oldRow.clinica_id && user.clinica_id === newRow.clinica_id
  }
  if (user.role === 'financeiro') {
    if (user.clinica_id !== oldRow.clinica_id || user.clinica_id !== newRow.clinica_id) {
      return false
    }
    return (
      oldRow.id === newRow.id &&
      oldRow.clinica_id === newRow.clinica_id &&
      oldRow.dentista_id === newRow.dentista_id &&
      oldRow.paciente_id === newRow.paciente_id &&
      oldRow.procedimento_id === newRow.procedimento_id &&
      oldRow.comissao_gerada === newRow.comissao_gerada
    )
  }
  return false
}

describe('Migration 20261206000002 - RLS RBAC Hardening', () => {
  it('permite finalização de prontuário em rascunho e bloqueia alteração após finalizado', () => {
    const updateMatch = migrationSql.match(
      /CREATE POLICY "rbac_restrictive_prontuarios_update"[\s\S]*?USING\s*\(([\s\S]*?)\)\s*WITH CHECK\s*\(([\s\S]*?)\);/
    )
    expect(updateMatch).not.toBeNull()
    const usingClause = updateMatch![1]
    const withCheckClause = updateMatch![2]

    expect(usingClause).toContain('finalizado = false')
    expect(withCheckClause).not.toContain('finalizado = false')
    expect(withCheckClause).toContain('up.clinica_id = prontuarios.clinica_id')

    const permissiveMatch = migrationSql.match(
      /CREATE POLICY "prontuarios_update_rascunho_apenas"[\s\S]*?AS PERMISSIVE[\s\S]*?FOR UPDATE[\s\S]*?USING\s*\(([\s\S]*?)\)\s*WITH CHECK\s*\(([\s\S]*?)\);/
    )
    expect(permissiveMatch).not.toBeNull()
    expect(permissiveMatch![1]).toContain('finalizado = false')
    expect(permissiveMatch![1]).toContain('clinica_id = public.get_my_clinica_id()')
    expect(permissiveMatch![2]).not.toContain('finalizado = false')
    expect(permissiveMatch![2]).toContain('clinica_id = public.get_my_clinica_id()')

    const dentista: UserCtx = { id: 'dent-1', role: 'dentista', clinica_id: 'clinica-1' }
    const rascunho: ProntuarioRow = { id: 'p-1', clinica_id: 'clinica-1', dentista_id: 'dent-1', finalizado: false }
    const finalizado: ProntuarioRow = { id: 'p-1', clinica_id: 'clinica-1', dentista_id: 'dent-1', finalizado: true }

    expect(canUpdateProntuario(dentista, rascunho, finalizado)).toBe(true)
    expect(canUpdateProntuario(dentista, finalizado, finalizado)).toBe(false)
    expect(canUpdateProntuario(dentista, finalizado, rascunho)).toBe(false)
  })

  it('respeita contexto ativo de clínica para Super Admin e bloqueia sem contexto ativo', () => {
    const superAdmin: UserCtx = {
      id: 'sa-1',
      role: 'super_admin',
      clinica_id: 'clinica-1',
      active_clinica_id: 'clinica-2',
    }
    const superAdminSemContexto: UserCtx = {
      id: 'sa-1',
      role: 'super_admin',
      clinica_id: 'clinica-1',
    }
    const rascunhoC2: ProntuarioRow = { id: 'p-2', clinica_id: 'clinica-2', dentista_id: 'dent-2', finalizado: false }
    const finalizadoC2: ProntuarioRow = { id: 'p-2', clinica_id: 'clinica-2', dentista_id: 'dent-2', finalizado: true }
    const rascunhoC1: ProntuarioRow = { id: 'p-1', clinica_id: 'clinica-1', dentista_id: 'dent-1', finalizado: false }
    const procC2: ProcedimentoRealizadoRow = { id: 'pr-2', clinica_id: 'clinica-2', dentista_id: 'dent-2' }
    const procC1: ProcedimentoRealizadoRow = { id: 'pr-1', clinica_id: 'clinica-1', dentista_id: 'dent-1' }

    expect(canUpdateProntuario(superAdmin, rascunhoC2, finalizadoC2)).toBe(true)
    expect(canUpdateProntuario(superAdmin, rascunhoC1, rascunhoC1)).toBe(false)
    expect(canInsertReceita(superAdmin, { id: 'r-2', clinica_id: 'clinica-2' })).toBe(true)
    expect(canInsertReceita(superAdmin, { id: 'r-1', clinica_id: 'clinica-1' })).toBe(false)
    expect(canSelectProcedimentoRealizado(superAdmin, procC2)).toBe(true)
    expect(canSelectProcedimentoRealizado(superAdmin, procC1)).toBe(false)
    expect(canUpdateProcedimentoRealizado(superAdmin, procC2, procC2)).toBe(true)
    expect(canUpdateProcedimentoRealizado(superAdmin, procC1, procC1)).toBe(false)

    expect(canUpdateProntuario(superAdminSemContexto, rascunhoC1, rascunhoC1)).toBe(false)
    expect(canInsertReceita(superAdminSemContexto, { id: 'r-1', clinica_id: 'clinica-1' })).toBe(false)
    expect(canSelectProcedimentoRealizado(superAdminSemContexto, procC1)).toBe(false)
    expect(canUpdateProcedimentoRealizado(superAdminSemContexto, procC1, procC1)).toBe(false)
  })

  it('permite financeiro inserir receita da própria clínica e bloqueia outra clínica', () => {
    expect(migrationSql).toContain('CREATE POLICY "rbac_permissive_receitas_insert_financeiro"')
    const financeiro: UserCtx = { id: 'fin-1', role: 'financeiro', clinica_id: 'clinica-1' }

    expect(canInsertReceita(financeiro, { id: 'r-1', clinica_id: 'clinica-1' })).toBe(true)
    expect(canInsertReceita(financeiro, { id: 'r-2', clinica_id: 'clinica-2' })).toBe(false)
  })

  it('dentista não pode inserir nem atualizar procedimentos_realizados e não altera prontuário de outro profissional', () => {
    const dentista1: UserCtx = { id: 'dent-1', role: 'dentista', clinica_id: 'clinica-1' }
    const meuProc: ProcedimentoRealizadoRow = { id: 'pr-1', clinica_id: 'clinica-1', dentista_id: 'dent-1' }
    const outroProc: ProcedimentoRealizadoRow = { id: 'pr-2', clinica_id: 'clinica-1', dentista_id: 'dent-2' }

    expect(canInsertProcedimentoRealizado(dentista1, meuProc)).toBe(false)
    expect(canInsertProcedimentoRealizado(dentista1, outroProc)).toBe(false)
    expect(canUpdateProcedimentoRealizado(dentista1, meuProc, meuProc)).toBe(false)
    expect(canUpdateProcedimentoRealizado(dentista1, meuProc, outroProc)).toBe(false)
    expect(canUpdateProcedimentoRealizado(dentista1, outroProc, outroProc)).toBe(false)

    const prontuarioOutro: ProntuarioRow = { id: 'p-2', clinica_id: 'clinica-1', dentista_id: 'dent-2', finalizado: false }
    expect(canUpdateProntuario(dentista1, prontuarioOutro, prontuarioOutro)).toBe(false)
  })

  it('bloqueia DELETE de prontuários para qualquer perfil comum', () => {
    expect(migrationSql).toContain('CREATE POLICY "rbac_restrictive_prontuarios_delete"')
    expect(migrationSql).toMatch(
      /CREATE POLICY "rbac_restrictive_prontuarios_delete"[\s\S]*?AS RESTRICTIVE[\s\S]*?FOR DELETE[\s\S]*?USING\s*\(\s*false\s*\)/
    )

    const row: ProntuarioRow = { id: 'p-1', clinica_id: 'clinica-1', dentista_id: 'u-1', finalizado: false }
    const roles: Role[] = ['super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao', 'financeiro']
    for (const role of roles) {
      expect(canDeleteProntuario({ id: 'u-1', role, clinica_id: 'clinica-1' }, row)).toBe(false)
    }
  })

  it('separa políticas de procedimentos_realizados por operação', () => {
    expect(migrationSql).toContain('CREATE POLICY "rbac_restrictive_procedimentos_realizados_select"')
    expect(migrationSql).toContain('CREATE POLICY "rbac_restrictive_procedimentos_realizados_insert"')
    expect(migrationSql).toContain('CREATE POLICY "rbac_restrictive_procedimentos_realizados_update"')
    expect(migrationSql).toContain('CREATE POLICY "rbac_restrictive_procedimentos_realizados_delete"')
    expect(migrationSql).not.toContain('CREATE POLICY "rbac_restrictive_procedimentos_realizados_all"')
  })

  it('dentista consegue consultar seus próprios procedimentos, mas não os de outro profissional', () => {
    const dentista1: UserCtx = { id: 'dent-1', role: 'dentista', clinica_id: 'clinica-1' }
    const meuProc: ProcedimentoRealizadoRow = {
      id: 'pr-1',
      clinica_id: 'clinica-1',
      dentista_id: 'dent-1',
    }
    const outroProc: ProcedimentoRealizadoRow = {
      id: 'pr-2',
      clinica_id: 'clinica-1',
      dentista_id: 'dent-2',
    }

    expect(canSelectProcedimentoRealizado(dentista1, meuProc)).toBe(true)
    expect(canSelectProcedimentoRealizado(dentista1, outroProc)).toBe(false)
  })

  it('financeiro consulta sua clínica e atualiza somente valor_cobrado e data_realizacao', () => {
    const financeiro: UserCtx = { id: 'fin-1', role: 'financeiro', clinica_id: 'clinica-1' }
    const procClinica1: ProcedimentoRealizadoRow = {
      id: 'pr-1',
      clinica_id: 'clinica-1',
      dentista_id: 'dent-1',
      paciente_id: 'pac-1',
      procedimento_id: 'proc-1',
      valor_cobrado: 200,
      comissao_gerada: 40,
      data_realizacao: '2026-12-06T10:00:00Z',
    }
    const procClinica1AtualizadoFinanceiro: ProcedimentoRealizadoRow = {
      ...procClinica1,
      valor_cobrado: 250,
      data_realizacao: '2026-12-07T10:00:00Z',
    }
    const procClinica1AlterandoDentista: ProcedimentoRealizadoRow = {
      ...procClinica1,
      dentista_id: 'dent-2',
    }
    const procClinica2: ProcedimentoRealizadoRow = {
      id: 'pr-2',
      clinica_id: 'clinica-2',
      dentista_id: 'dent-2',
    }

    expect(canSelectProcedimentoRealizado(financeiro, procClinica1)).toBe(true)
    expect(canUpdateProcedimentoRealizado(financeiro, procClinica1, procClinica1AtualizadoFinanceiro)).toBe(true)
    expect(canUpdateProcedimentoRealizado(financeiro, procClinica1, procClinica1AlterandoDentista)).toBe(false)
    expect(canSelectProcedimentoRealizado(financeiro, procClinica2)).toBe(false)
    expect(canUpdateProcedimentoRealizado(financeiro, procClinica2, procClinica2)).toBe(false)

    const triggerMatch = migrationSql.match(
      /IF v_role = 'dentista' THEN([\s\S]*?)ELSIF v_role = 'financeiro' THEN([\s\S]*?)END IF;/
    )
    expect(triggerMatch).not.toBeNull()
    expect(triggerMatch![1]).toContain('NEW.data_realizacao IS DISTINCT FROM OLD.data_realizacao')
    expect(triggerMatch![2]).not.toContain('NEW.data_realizacao IS DISTINCT FROM OLD.data_realizacao')
    expect(triggerMatch![2]).not.toContain('NEW.valor_cobrado IS DISTINCT FROM OLD.valor_cobrado')
  })

  it('recepção não consegue acessar nem alterar procedimentos_realizados', () => {
    const recepcao: UserCtx = { id: 'rec-1', role: 'recepcao', clinica_id: 'clinica-1' }
    const proc: ProcedimentoRealizadoRow = {
      id: 'pr-1',
      clinica_id: 'clinica-1',
      dentista_id: 'dent-1',
    }

    expect(canSelectProcedimentoRealizado(recepcao, proc)).toBe(false)
    expect(canInsertProcedimentoRealizado(recepcao, proc)).toBe(false)
    expect(canUpdateProcedimentoRealizado(recepcao, proc, proc)).toBe(false)
  })
})
