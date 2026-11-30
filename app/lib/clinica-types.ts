export interface AuditLog {
  id: string
  user_id: string | null
  user_nome: string | null
  action: string
  entity: string
  details: Record<string, unknown> | null
  created_at: string
}

export interface ComplianceStats {
  totalPacientes: number
  pacientesComAceite: number
  pacientesSemAceite: number
  totalLogsHoje: number
  ultimoEvento: string | null
}

export interface InvoiceItem {
  id: string
  numero: string
  dataEmissao: string
  valor: number
  status: 'pago' | 'pendente' | 'falha'
  plano: string
  metodo: string
  urlComprovante?: string
}

export interface ClinicSubscriptionData {
  clinicaId: string
  nomeClinica: string
  planoId: 'essencial' | 'premium' | 'enterprise'
  planoNome: string
  status: 'ativo' | 'trial' | 'inadimplente' | 'cancelado' | 'pendente'
  statusLabel: string
  statusCor: 'verde' | 'amarelo' | 'vermelho' | 'cinza'
  diasRestantesTrial?: number
  trialEndsAt?: string | null
  valorPlano: number
  isLifetime: boolean
  isSuperAdmin: boolean
  periodoFim: string | null
  cancelamentoEm: string | null
  dentistasCadastrados: number
  dentistasLimite: number | 'Ilimitado'
  pacientesCadastrados: number
  faturas: InvoiceItem[]
  stripeCustomerId: string | null
  podeGerenciar: boolean
}

export interface ClinicaSettings {
  id: string
  nome: string
  cnpj: string | null
  telefone: string | null
  email: string | null
  cro_responsavel: string | null
  endereco: string | null
  site: string | null
  logo_url: string | null
  nome_exibido: string | null
  updated_at: string
  clinica_id?: string | null
}
