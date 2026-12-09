import * as fs from 'fs'
import * as path from 'path'
import { describe, expect, it } from 'vitest'

/**
 * Verificações estáticas da migration incremental da Etapa 2F.
 *
 * IMPORTANTE: Estes testes validam apenas o conteúdo estático do arquivo SQL
 * de migration. A execução efetiva em PostgreSQL (com gatilho AFTER INSERT
 * em auth.users e tabela public.user_profiles) é coberta separadamente pelo
 * script SQL em tests/sql/test_handle_new_user.sql.
 */
describe('handle_new_user() — verificação estática da migration incremental (Etapa 2F)', () => {
  const migrationPath = path.join(
    process.cwd(),
    'supabase',
    'migrations',
    '20261206000001_fix_handle_new_user_preserve_role_on_conflict.sql'
  )

  it('define public.handle_new_user() com SECURITY DEFINER, search_path vazio e RETURN NEW', () => {
    const sql = fs.readFileSync(migrationPath, 'utf-8')

    expect(sql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+"?public"?\."?handle_new_user"?\(\)\s+RETURNS\s+"?trigger"?/i)
    expect(sql).toMatch(/LANGUAGE\s+"?plpgsql"?\s+SECURITY\s+DEFINER/i)
    expect(sql).toMatch(/SET\s+"?search_path"?\s+TO\s+''/i)
    expect(sql).toMatch(/RETURN\s+NEW\s*;/i)
  })

  it('preserva a inserção inicial com role = admin_clinica para novos usuários', () => {
    const sql = fs.readFileSync(migrationPath, 'utf-8')

    expect(sql).toMatch(/INSERT\s+INTO\s+public\.user_profiles\s*\(\s*id\s*,\s*nome\s*,\s*email\s*,\s*role\s*\)/i)
    expect(sql).toMatch(/'admin_clinica'/i)
  })

  it('no ON CONFLICT (id) DO UPDATE atualiza somente email e nunca altera role ou clinica_id', () => {
    const sqlWithoutComments = fs
      .readFileSync(migrationPath, 'utf-8')
      .replace(/--.*$/gm, '')

    const onConflictMatch = sqlWithoutComments.match(/ON\s+CONFLICT\s*\(\s*id\s*\)\s*DO\s+UPDATE([\s\S]*?);/i)
    expect(onConflictMatch).not.toBeNull()

    const doUpdateClause = onConflictMatch![1]
    expect(doUpdateClause).toMatch(/SET\s+email\s*=\s*EXCLUDED\.email/i)
    expect(doUpdateClause).not.toMatch(/\brole\b/i)
    expect(doUpdateClause).not.toMatch(/\bclinica_id\b/i)
    expect(doUpdateClause).not.toMatch(/\bCASE\b/i)
  })

  it('não altera a estrutura de user_profiles nem outras funções ou triggers', () => {
    const sql = fs.readFileSync(migrationPath, 'utf-8')

    expect(sql).not.toMatch(/ALTER\s+TABLE/i)
    expect(sql).not.toMatch(/CREATE\s+TRIGGER/i)
    expect(sql).not.toMatch(/DROP\s+TRIGGER/i)
  })
})
