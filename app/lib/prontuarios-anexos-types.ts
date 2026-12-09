import type { AnexoCategoria } from '@/app/lib/prontuarios-anexos'

export interface ProntuarioAnexoItem {
  id: string
  clinica_id: string
  paciente_id: string
  prontuario_id: string
  nome_original: string
  categoria: AnexoCategoria
  mime_type: string
  tamanho_bytes: number
  descricao: string | null
  uploaded_by: string
  created_at: string
  profissional_nome?: string | null
}
