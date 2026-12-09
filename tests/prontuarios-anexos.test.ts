import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  ANEXO_MAX_SIZE_BYTES,
  buildAnexoStoragePath,
  sanitizeOriginalFilename,
  validateAnexoFile,
} from '@/app/lib/prontuarios-anexos'

const mockRequireActiveClinic = vi.fn()
const mockCheckServerAuth = vi.fn()
const mockLogAction = vi.fn()

vi.mock('@/app/lib/auth-guards', () => ({
  requireActiveClinic: (...args: unknown[]) => mockRequireActiveClinic(...args),
}))

vi.mock('@/app/lib/rbac', () => ({
  checkServerAuth: (...args: unknown[]) => mockCheckServerAuth(...args),
}))

vi.mock('@/app/lib/logger', () => ({
  logAction: (...args: unknown[]) => mockLogAction(...args),
}))

import {
  deleteProntuarioAnexo,
  getAnexoSignedUrl,
  listProntuarioAnexos,
  uploadProntuarioAnexo,
} from '@/app/actions/prontuarios-anexos'

describe('Prontuários Anexos — Validação de Arquivos', () => {
  it('aceita PDF, JPEG, PNG e WebP dentro do limite', () => {
    expect(validateAnexoFile({ name: 'exame.pdf', type: 'application/pdf', size: 1024 }).valid).toBe(true)
    expect(validateAnexoFile({ name: 'rx.jpg', type: 'image/jpeg', size: 2048 }).valid).toBe(true)
    expect(validateAnexoFile({ name: 'foto.png', type: 'image/png', size: 4096 }).valid).toBe(true)
    expect(validateAnexoFile({ name: 'foto.webp', type: 'image/webp', size: 4096 }).valid).toBe(true)
  })

  it('rejeita executáveis, formatos desconhecidos e MIME incompatível', () => {
    expect(validateAnexoFile({ name: 'malware.exe', type: 'application/x-msdownload', size: 500 }).valid).toBe(false)
    expect(validateAnexoFile({ name: 'script.js', type: 'text/javascript', size: 500 }).valid).toBe(false)
    expect(validateAnexoFile({ name: 'falso.pdf', type: 'image/png', size: 500 }).valid).toBe(false)
  })

  it('rejeita nomes com path traversal e arquivos acima de 10 MB', () => {
    expect(validateAnexoFile({ name: '../segredo.pdf', type: 'application/pdf', size: 500 }).valid).toBe(false)
    expect(validateAnexoFile({ name: 'grande.pdf', type: 'application/pdf', size: ANEXO_MAX_SIZE_BYTES + 1 }).valid).toBe(false)
    expect(validateAnexoFile({ name: 'vazio.pdf', type: 'application/pdf', size: 0 }).valid).toBe(false)
  })

  it('gera storage path isolado por clinica/paciente/prontuario e sanitiza nome', () => {
    const p = buildAnexoStoragePath({
      clinicaId: 'cli-1',
      pacienteId: 'pac-1',
      prontuarioId: 'prn-1',
      extension: 'pdf',
      uniqueId: 'uuid-123',
    })
    expect(p).toBe('cli-1/pac-1/prn-1/uuid-123.pdf')
    expect(sanitizeOriginalFilename('C:\\fakepath\\exame<1>.pdf')).toBe('exame_1_.pdf')
  })
})

describe('Prontuários Anexos — Autorização e Isolamento Multi-Tenant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireActiveClinic.mockResolvedValue('cli-1')
  })

  it('bloqueia recepcao/financeiro ao listar anexos', async () => {
    mockCheckServerAuth.mockRejectedValue(new Error("Acesso negado: Perfil 'recepcao' sem permissão."))
    const res = await listProntuarioAnexos('prn-1')
    expect(res.success).toBe(false)
  })

  it('bloqueia acesso a anexo de outra clínica em getAnexoSignedUrl', async () => {
    const mockSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { id: 'anx-1', clinica_id: 'cli-2', storage_path: 'cli-2/p/r/a.pdf', nome_original: 'a.pdf', mime_type: 'application/pdf' },
              error: null,
            }),
          }),
        }),
      }),
    }
    mockCheckServerAuth.mockResolvedValue({
      user: { id: 'usr-1' },
      profile: { role: 'dentista', clinica_id: 'cli-1' },
      supabase: mockSupabase,
    })

    const res = await getAnexoSignedUrl('anx-1')
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toContain('outra clínica')
    }
  })

  it('impede dentista de excluir anexo enviado por outro profissional', async () => {
    const mockSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { id: 'anx-1', clinica_id: 'cli-1', prontuario_id: 'prn-1', storage_path: 'cli-1/p/r/a.pdf', uploaded_by: 'outro-dentista' },
              error: null,
            }),
          }),
        }),
      }),
    }
    mockCheckServerAuth.mockResolvedValue({
      user: { id: 'dentista-1' },
      profile: { role: 'dentista', clinica_id: 'cli-1' },
      supabase: mockSupabase,
    })

    const res = await deleteProntuarioAnexo('anx-1')
    expect(res.success).toBe(false)
  })

  it('remove arquivo do Storage se o insert de metadados falhar (anti-órfão)', async () => {
    const mockRemove = vi.fn().mockResolvedValue({ error: null })
    const mockUpload = vi.fn().mockResolvedValue({ error: null })
    const mockSupabase = {
      from: (table: string) => {
        if (table === 'prontuarios') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({ data: { id: 'prn-1', clinica_id: 'cli-1', paciente_id: 'pac-1' }, error: null }),
              }),
            }),
          }
        }
        if (table === 'pacientes') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({ data: { id: 'pac-1', clinica_id: 'cli-1' }, error: null }),
              }),
            }),
          }
        }
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({ data: null, error: { message: 'DB error' } }),
            }),
          }),
        }
      },
      storage: {
        from: () => ({
          upload: mockUpload,
          remove: mockRemove,
        }),
      },
    }

    mockCheckServerAuth.mockResolvedValue({
      user: { id: 'dentista-1' },
      profile: { role: 'dentista', clinica_id: 'cli-1' },
      supabase: mockSupabase,
    })

    const formData = new FormData()
    formData.append('file', new File(['conteudo'], 'exame.pdf', { type: 'application/pdf' }))
    formData.append('prontuario_id', 'prn-1')
    formData.append('paciente_id', 'pac-1')
    formData.append('categoria', 'exame_pdf')

    const res = await uploadProntuarioAnexo(formData)
    expect(res.success).toBe(false)
    expect(mockUpload).toHaveBeenCalledTimes(1)
    expect(mockRemove).toHaveBeenCalledTimes(1)
  })
})

describe('Migration 20261207000005_prontuarios_anexos_storage.sql', () => {
  it('define bucket privado, RLS de storage e RLS de prontuarios_anexos', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261207000005_prontuarios_anexos_storage.sql'),
      'utf-8'
    )
    expect(sql).toContain("'prontuarios-anexos'")
    expect(sql).toContain('false')
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
    expect(sql).toContain('prontuarios_anexos_select_clinica_rbac')
    expect(sql).toContain('prontuarios_anexos_insert_clinica_rbac')
    expect(sql).toContain('prontuarios_anexos_delete_clinica_rbac')
  })
})
