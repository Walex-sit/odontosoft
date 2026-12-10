export type FilaPrioridade = 'baixa' | 'normal' | 'alta' | 'urgente'
export type FilaPeriodo = 'manha' | 'tarde' | 'noite' | 'qualquer'
export type FilaStatus = 'aguardando' | 'agendado' | 'cancelado'

export interface FilaEsperaItem {
  id: string
  clinica_id: string
  paciente_id: string
  paciente_nome: string
  paciente_telefone: string | null
  dentista_id: string | null
  dentista_nome: string | null
  procedimento: string | null
  prioridade: FilaPrioridade
  preferencia_periodo: FilaPeriodo
  observacoes: string | null
  status: FilaStatus
  agendamento_id: string | null
  created_at: string
}
