'use server';

import { checkServerAuth } from '../lib/rbac';
import { resolveAuthorizedClinicId } from '../lib/auth-guards';

const RELATORIO_CLINICO_ROLES = [
  'super_admin',
  'admin',
  'admin_clinica',
  'dentista',
  'recepcao',
];

function getNextDayIso(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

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

export async function exportPacientesRelatorio(
  dataInicial: string,
  dataFinal: string
): Promise<{ success: boolean; data: PacienteRelatorioRow[]; error?: string }> {
  try {
    if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
      return { success: false, data: [], error: 'Período inválido para exportação.' };
    }

    const { user, profile, supabase } = await checkServerAuth(RELATORIO_CLINICO_ROLES);
    const { clinicaId, error: clinicError } = await resolveAuthorizedClinicId(
      supabase,
      user,
      profile
    );
    if (clinicError || !clinicaId) {
      return {
        success: false,
        data: [],
        error: clinicError || 'Contexto de clínica inválido ou não selecionado.',
      };
    }

    const { data, error } = await supabase
      .from('pacientes')
      .select(
        'nome, telefone, whatsapp, email, cpf_mascarado, data_nascimento, convenio, genero, cidade, created_at'
      )
      .eq('clinica_id', clinicaId)
      .gte('created_at', `${dataInicial}T00:00:00-03:00`)
      .lt('created_at', `${getNextDayIso(dataFinal)}T00:00:00-03:00`)
      .order('nome', { ascending: true });

    if (error) {
      return { success: false, data: [], error: error.message };
    }

    return { success: true, data: (data ?? []) as PacienteRelatorioRow[] };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    return { success: false, data: [], error: msg };
  }
}

export async function exportAgendamentosRelatorio(
  dataInicial: string,
  dataFinal: string
): Promise<{ success: boolean; data: AgendamentoRelatorioRow[]; error?: string }> {
  try {
    if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
      return { success: false, data: [], error: 'Período inválido para exportação.' };
    }

    const { user, profile, supabase } = await checkServerAuth(RELATORIO_CLINICO_ROLES);
    const { clinicaId, error: clinicError } = await resolveAuthorizedClinicId(
      supabase,
      user,
      profile
    );
    if (clinicError || !clinicaId) {
      return {
        success: false,
        data: [],
        error: clinicError || 'Contexto de clínica inválido ou não selecionado.',
      };
    }

    const { data, error } = await supabase
      .from('agendamentos')
      .select('data_consulta, hora_consulta, procedimento, status, observacoes, pacientes(nome, telefone)')
      .eq('clinica_id', clinicaId)
      .gte('data_consulta', dataInicial)
      .lte('data_consulta', dataFinal)
      .order('data_consulta', { ascending: true })
      .order('hora_consulta', { ascending: true });

    if (error) {
      return { success: false, data: [], error: error.message };
    }

    const rows: AgendamentoRelatorioRow[] = (data ?? []).map((a) => {
      const pac = a.pacientes as unknown as { nome?: string; telefone?: string } | null | undefined;
      return {
        data_consulta: a.data_consulta ?? null,
        hora_consulta: a.hora_consulta ?? null,
        procedimento: a.procedimento ?? null,
        status: a.status ?? null,
        observacoes: a.observacoes ?? null,
        paciente_nome: pac?.nome ?? null,
        paciente_telefone: pac?.telefone ?? null,
      };
    });

    return { success: true, data: rows };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    return { success: false, data: [], error: msg };
  }
}
