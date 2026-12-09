export interface PacienteRelatorioRow {
  nome: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cpf_mascarado: string | null;
  data_nascimento: string | null;
  convenio: string | null;
  genero: string | null;
  cidade: string | null;
  created_at: string | null;
}

export interface AgendamentoRelatorioRow {
  data_consulta: string | null;
  hora_consulta: string | null;
  procedimento: string | null;
  status: string | null;
  observacoes: string | null;
  paciente_nome: string | null;
  paciente_telefone: string | null;
}
