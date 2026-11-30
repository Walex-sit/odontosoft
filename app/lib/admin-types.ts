export interface GlobalMetrics {
  totalClinicas: number
  clinicasAtivas: number
  clinicasTrial: number
  clinicasInadimplentes: number
  clinicasCanceladas: number
  totalUsuarios: number
  usuariosPorRole: {
    super_admin: number
    admin_clinica: number
    dentista: number
    recepcao: number
    financeiro: number
  }
  totalPacientes: number
  totalConsultas: number
  mrrEstimado: number
  planosDistribuicao: {
    basico: number
    profissional: number
    enterprise: number
  }
  novasClinicasUltimos30Dias: number
}

export interface GlobalClinicaItem {
  id: string
  nome: string
  cnpj: string | null
  telefone: string | null
  email: string | null
  plano: 'basico' | 'profissional' | 'enterprise'
  status_assinatura: 'trial' | 'ativo' | 'inadimplente' | 'cancelado' | 'pendente'
  trial_ends_at: string | null
  ativo: boolean
  criado_em: string
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  totalUsuarios?: number
  totalPacientes?: number
}

export interface GlobalUserItem {
  id: string
  nome: string
  email: string | null
  role: string
  especialidade: string | null
  clinica_id: string | null
  clinica_nome?: string | null
  is_lifetime: boolean
  created_at: string
}

export interface ClinicaUsersSummary {
  id: string
  nome: string
  cnpj: string | null
  email: string | null
  status_assinatura: 'trial' | 'ativo' | 'inadimplente' | 'cancelado' | 'pendente'
  ativo: boolean
  criado_em: string
  totalUsuarios: number
  usuariosPorRole: {
    admin_clinica: number
    dentista: number
    recepcao: number
    financeiro: number
    outros: number
  }
}
