export interface Paciente {
  id: string
  clinica_id: string | null
  nome: string
  cpf_mascarado: string | null
  cpf_raw?: string | null
  rg: string | null
  data_nascimento: string | null
  genero: string | null
  telefone: string | null
  whatsapp: boolean | null
  email: string | null
  cep: string | null
  rua: string | null
  numero: string | null
  bairro: string | null
  cidade: string | null
  endereco: string | null
  convenio: string | null
  lgpd_aceite: boolean | null
  lgpd_aceite_em: string | null
  anonimizado?: boolean | null
  anonimizado_em?: string | null
  motivo_anonimizacao?: string | null
  created_at: string
  user_id: string | null
}

export interface ConformidadeConsentimento {
  paciente_id: string | null
  paciente_nome: string | null
  clinica_id: string | null
  tipo_termo: 'LGPD' | 'TCLE' | 'TCLE_MENOR' | null
  versao_termo: string | null
  consentimento_id: string | null
  status: 'ativo' | 'revogado' | 'expirado' | 'pendente' | null
  manifestado_em: string | null
  revogado_em: string | null
  meio: 'eletronico_interno' | 'upload_legado' | 'email_confirmado' | 'whatsapp_confirmado' | null
  responsavel_nome: string | null
  responsavel_tipo: 'proprio_paciente' | 'pai_mae' | 'tutor_legal' | 'curador' | null
  finalidades: Record<string, boolean> | null
  possui_evidencia: boolean | null
  registrado_em: string | null
}

export interface TermoPrivacidade {
  id: string
  clinica_id: string
  tipo: 'LGPD' | 'TCLE' | 'TCLE_MENOR'
  versao: string
  texto_hash: string
  publicado_em: string
  ativo: boolean
  created_at: string
}

export type StatusDente =
  | 'saudavel'
  | 'carie'
  | 'restaurado'
  | 'ausente'
  | 'extrair'
  | 'canal'
  | 'implante'
  | 'fraturado'
  | 'coroa'

export type TipoArcada = 'permanente' | 'deciduo'

export type ReminderType = 'confirmacao' | 'lembrete_24h' | 'pre_operatorio' | 'retorno'
