export interface AgendamentoDia {
  id: string;
  hora_consulta: string;
  procedimento: string | null;
  status: string;
  paciente_nome: string;
}

export interface EstoqueCritico {
  id: string;
  nome: string;
  quantidade: number;
  minimo: number;
  unidade: string;
}

export interface DespesaVencida {
  id: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  dias_atraso: number;
}
