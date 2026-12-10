export interface Convenio {
  id: string
  clinica_id: string
  nome: string
  codigo_ans: string | null
  cnpj: string | null
  telefone: string | null
  email: string | null
  observacoes: string | null
  ativo: boolean
  created_at: string
}
