import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { getToolsVisibility } from '@/app/lib/permissions'

describe('Topbar — Dropdown Ferramentas (RBAC, Contexto Super Admin e Posicionamento)', () => {
  describe('getToolsVisibility — Permissões por perfil e contexto', () => {
    it('admin comum enxerga todas as ferramentas', () => {
      expect(getToolsVisibility('admin', false)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: true,
        canSeeProntuarios: true,
        canSeeFinancialGroup: true,
      })
    })

    it('admin_clinica enxerga todas as ferramentas', () => {
      expect(getToolsVisibility('admin_clinica', false)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: true,
        canSeeProntuarios: true,
        canSeeFinancialGroup: true,
      })
    })

    it('dentista enxerga ferramentas, atos médicos e prontuários, mas não módulo financeiro', () => {
      expect(getToolsVisibility('dentista', false)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: true,
        canSeeProntuarios: true,
        canSeeFinancialGroup: false,
      })
    })

    it('recepcao enxerga apenas Ferramentas (Calculadora), sem atos médicos, prontuários ou financeiro', () => {
      expect(getToolsVisibility('recepcao', false)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: false,
        canSeeProntuarios: false,
        canSeeFinancialGroup: false,
      })
    })

    it('financeiro enxerga Ferramentas e módulo financeiro, sem atos médicos ou prontuários', () => {
      expect(getToolsVisibility('financeiro', false)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: false,
        canSeeProntuarios: false,
        canSeeFinancialGroup: true,
      })
    })

    it('super_admin sem contexto de clínica ativa NÃO enxerga o botão Ferramentas nem atos médicos', () => {
      const vis = getToolsVisibility('super_admin', false)
      expect(vis.canSeeTools).toBe(false)
      expect(vis.canSeeMedicalDocs).toBe(false)
    })

    it('super_admin com contexto de clínica ativa enxerga todas as ferramentas da clínica', () => {
      expect(getToolsVisibility('super_admin', true)).toEqual({
        canSeeTools: true,
        canSeeMedicalDocs: true,
        canSeeProntuarios: true,
        canSeeFinancialGroup: true,
      })
    })
  })

  describe('Topbar.tsx — Posicionamento, overflow e eventos', () => {
    const topbarPath = path.resolve(process.cwd(), 'app/components/Topbar.tsx')
    const topbarSource = fs.readFileSync(topbarPath, 'utf-8')

    it('header mantém overflow-visible e z-50 acima do AdminContextBanner', () => {
      expect(topbarSource).toContain('<header className="relative h-16 w-full flex items-center justify-between')
      expect(topbarSource).toContain('z-50 overflow-visible')
    })

    it('wrapper do botão Ferramentas possui relative e ref={toolsMenuRef}', () => {
      expect(topbarSource).toContain('<div className="relative" ref={toolsMenuRef}>')
    })

    it('dropdown Ferramentas usa sm:absolute (não apenas fixed) com sm:top-full e z-[70]', () => {
      expect(topbarSource).toContain('sm:absolute sm:left-auto sm:right-0 sm:top-full')
      expect(topbarSource).toContain('z-[70]')
    })

    it('usa pointerdown com toolsMenuRef.current.contains e cleanup no useEffect', () => {
      expect(topbarSource).toContain("document.addEventListener('pointerdown', handlePointerDown)")
      expect(topbarSource).toContain("document.removeEventListener('pointerdown', handlePointerDown)")
      expect(topbarSource).toContain('toolsMenuRef.current && !toolsMenuRef.current.contains(target)')
    })

    it('fecha o dropdown Ferramentas ao pressionar Escape', () => {
      expect(topbarSource).toContain("if (event.key === 'Escape')")
      expect(topbarSource).toContain('setIsToolsOpen(false)')
    })
  })
})
