/**
 * tests/use-server-exports.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Garante que arquivos com a diretiva 'use server' exportem APENAS funções
 * assíncronas (async function) — nunca tipos, interfaces, constantes nem
 * re-exports.
 *
 * Por que isso importa:
 *   O Turbopack / React Server Components serializam o módulo 'use server'
 *   para a borda de servidor→cliente. Exportar tipos (que existem apenas em
 *   tempo de compilação) não causa erro com `tsc` nem com `next build`, mas
 *   pode causar ReferenceError em tempo de execução em dev (Turbopack) quando
 *   o bundler tenta incluir a referência no bundle de cliente. O padrão seguro
 *   é: tipos em arquivos `app/lib/*.ts` sem 'use server', importados com
 *   `import type` pelos consumidores.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { describe, it, expect } from 'vitest'
import * as ts from 'typescript'
import * as fs from 'fs'
import * as path from 'path'

function walk(dir: string): string[] {
  const out: string[] = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p)
  }
  return out
}

interface Violation {
  file: string
  line: number
  kind: string
  text: string
}

function findViolations(): Violation[] {
  const violations: Violation[] = []

  for (const f of walk('app')) {
    const src = fs.readFileSync(f, 'utf8')
    // Only check files with the 'use server' directive at the top
    if (!/^\s*['"]use server['"]/.test(src)) continue

    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true)

    for (const st of sf.statements) {
      const hasExport =
        'modifiers' in st &&
        (st as ts.HasModifiers).modifiers?.some((m: ts.ModifierLike) => m.kind === ts.SyntaxKind.ExportKeyword)

      // export declaration: `export type { X }` or `export { X } from '...'` — forbidden
      if (ts.isExportDeclaration(st)) {
        violations.push({
          file: f,
          line: sf.getLineAndCharacterOfPosition(st.getStart()).line + 1,
          kind: ts.SyntaxKind[st.kind],
          text: st.getText(sf).split('\n')[0],
        })
        continue
      }

      if (!hasExport) continue

      // export async function — allowed
      const isAsyncFn =
        ts.isFunctionDeclaration(st) &&
        (st as ts.FunctionDeclaration).modifiers?.some((m: ts.ModifierLike) => m.kind === ts.SyntaxKind.AsyncKeyword)
      if (isAsyncFn) continue

      // interface / type alias / class / const / var / let — forbidden
      violations.push({
        file: f,
        line: sf.getLineAndCharacterOfPosition(st.getStart()).line + 1,
        kind: ts.SyntaxKind[st.kind],
        text: st.getText(sf).split('\n')[0],
      })
    }
  }

  return violations
}

describe('Lint: arquivos "use server" não devem exportar tipos, interfaces ou constantes', () => {
  it('todos os exports em arquivos "use server" são funções async', () => {
    const violations = findViolations()

    if (violations.length > 0) {
      const report = violations
        .map((v) => `  ${v.file}:${v.line} [${v.kind}] ${v.text}`)
        .join('\n')
      expect.fail(
        `Encontradas ${violations.length} export(s) não-async em arquivos "use server":\n${report}\n\n` +
          'Mova tipos/interfaces/constantes para app/lib/*.ts (sem "use server") e use `import type` nos consumidores.',
      )
    }

    expect(violations).toHaveLength(0)
  })
})
