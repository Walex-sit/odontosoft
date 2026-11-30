'use server';

/**
 * app/actions/financeiro.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Server Actions para o módulo Financeiro — Fluxo de Caixa.
 *
 * Segurança (T001):
 *  ✅ Usa createServerClient() — autenticado via JWT/cookie → RLS ativo.
 *  ✅ clinica_id é isolado automaticamente pelo RLS por clínica.
 *  ✅ Sem service_role ou bypass de RLS.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createServerClient } from '@/app/lib/supabase/server';
import { requireActiveClinic } from '@/app/lib/auth-guards';
import type { Database } from '@/app/lib/database.types';
import {
  getTodaySaoPaulo,
  getMonthBoundsSaoPaulo,
  getDateRangeBoundsSaoPaulo,
} from '@/app/lib/date-sao-paulo';
import {
  STATUS_RECEITA_PAGA,
  isReceitaPaga,
  calcularReceitaRecebida,
  calcularProducaoTotal,
} from '@/app/lib/financeiro-utils';

type ReceitaUpdate = Database['public']['Tables']['receitas']['Update'];
type DespesaUpdate = Database['public']['Tables']['despesas']['Update'];
type ProcedimentoRealizadoUpdate = Database['public']['Tables']['procedimentos_realizados']['Update'];

// ─── Tipos Públicos ────────────────────────────────────────────────────────

type PeriodoFilter =
  | 'este_mes'
  | 'mes_passado'
  | '7'
  | '30'
  | '90'
  | 'este_ano'
  | 'todos';

type StatusFilter = 'todos' | 'pago' | 'pendente' | 'vencido';

interface LancamentosFilter {
  periodo: PeriodoFilter;
  status: StatusFilter;
  profissionalId: string; // '' ou 'todos' = todos os profissionais
  busca: string;
}

interface LancamentoFinanceiro {
  id: string;
  data: string; // ISO date string
  descricao: string;
  categoria: string;
  forma: string;
  valor: number;
  tipo: 'entrada' | 'saida';
  status: string;
  profissional_id: string | null;
  profissional_nome: string | null;
  origem: 'receita' | 'procedimento' | 'despesa';
}

interface KpisFinanceiro {
  faturamentoTotal: number;
  totalRecebido: number;
  producaoTotal?: number;
  aReceber: number;
  inadimplencia: number;
  despesasPeriodo: number;
}

interface LancamentosResult {
  success: boolean;
  data: LancamentoFinanceiro[];
  kpis: KpisFinanceiro;
  error?: string;
}

interface ProfissionalSelectItem {
  id: string;
  nome: string;
}

interface ProfissionaisResult {
  success: boolean;
  data: ProfissionalSelectItem[];
  error?: string;
}

// ─── Helpers internos ─────────────────────────────────────────────────────

/**
 * Calcula o range de datas e limites ISO em `America/Sao_Paulo` com base no filtro de período.
 * Retorna null se o período for 'todos'.
 */
function calcDateRange(
  periodo: PeriodoFilter
): { inicio: string; fim: string; startISO: string; endISO: string } | null {
  if (periodo === 'todos') return null;

  const { todayDate, year, monthIndex } = getTodaySaoPaulo();

  if (periodo === 'este_mes') {
    const b = getMonthBoundsSaoPaulo(year, monthIndex);
    return { inicio: b.startDate, fim: b.endDate, startISO: b.startISO, endISO: b.endISO };
  }

  if (periodo === 'mes_passado') {
    const b = getMonthBoundsSaoPaulo(year, monthIndex - 1);
    return { inicio: b.startDate, fim: b.endDate, startISO: b.startISO, endISO: b.endISO };
  }

  if (periodo === 'este_ano') {
    const inicio = `${year}-01-01`;
    const fim = `${year}-12-31`;
    const bounds = getDateRangeBoundsSaoPaulo(inicio, fim);
    return { inicio, fim, ...bounds };
  }

  // '7', '30', '90' — últimos N dias (calendário em America/Sao_Paulo)
  const dias = parseInt(periodo, 10);
  const [y, m, d] = todayDate.split('-').map(Number);
  const inicioDt = new Date(Date.UTC(y, m - 1, d - dias));
  const pad = (n: number) => String(n).padStart(2, '0');
  const inicio = `${inicioDt.getUTCFullYear()}-${pad(inicioDt.getUTCMonth() + 1)}-${pad(inicioDt.getUTCDate())}`;
  const bounds = getDateRangeBoundsSaoPaulo(inicio, todayDate);
  return { inicio, fim: todayDate, ...bounds };
}

// ─── Action: Buscar Lançamentos Financeiros ───────────────────────────────

export async function fetchLancamentosFinanceiros(
  filters: LancamentosFilter
): Promise<LancamentosResult> {
  const emptyKpis: KpisFinanceiro = {
    faturamentoTotal: 0,
    totalRecebido: 0,
    aReceber: 0,
    inadimplencia: 0,
    despesasPeriodo: 0,
  };

  try {
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, data: [], kpis: emptyKpis, error: 'Não autorizado.' };
    }

    const dateRange = calcDateRange(filters.periodo);
    const isProfissionalFiltered =
      typeof filters.profissionalId === 'string' &&
      filters.profissionalId.trim() !== '' &&
      filters.profissionalId.trim() !== 'todos';
    const targetProfissionalId = isProfissionalFiltered ? filters.profissionalId.trim() : null;

    // ── 1. Perfis de Profissionais para Mapeamento de Nomes ───────────────
    const { data: profisRaw } = await supabase
      .from('user_profiles')
      .select('id, nome');
    const profisMap: Record<string, string> = Object.fromEntries(
      (profisRaw ?? []).map((p) => [p.id, p.nome])
    );

    // ── 2. Receitas ──────────────────────────────────────────────────────
    let receitasQuery = supabase
      .from('receitas')
      .select('id, descricao, valor, status, created_at, profissional_id, tipo_receituario, observacoes')
      .order('created_at', { ascending: false });

    if (dateRange) {
      receitasQuery = receitasQuery
        .gte('created_at', dateRange.startISO)
        .lte('created_at', dateRange.endISO);
    }

    if (filters.status !== 'todos') {
      if (filters.status === 'pago') {
        receitasQuery = receitasQuery.in('status', [...STATUS_RECEITA_PAGA]);
      } else if (filters.status === 'pendente') {
        receitasQuery = receitasQuery.in('status', ['pendente', 'ativo', 'em_aberto', null as unknown as string]);
      }
    }

    if (targetProfissionalId) {
      receitasQuery = receitasQuery.eq('profissional_id', targetProfissionalId);
    }

    const { data: receitasRaw, error: receitasError } = await receitasQuery;

    if (receitasError) {
      console.error('[financeiro.fetchLancamentosFinanceiros] receitas:', receitasError.message);
    }

    // ── 3. Procedimentos Realizados (Produção Clínica dos Dentistas) ────────
    let procsQuery = supabase
      .from('procedimentos_realizados')
      .select('id, valor_cobrado, comissao_gerada, data_realizacao, created_at, dentista_id, procedimento_id, paciente_id')
      .order('data_realizacao', { ascending: false });

    if (dateRange) {
      procsQuery = procsQuery
        .gte('data_realizacao', dateRange.startISO)
        .lte('data_realizacao', dateRange.endISO);
    }

    if (targetProfissionalId) {
      procsQuery = procsQuery.eq('dentista_id', targetProfissionalId);
    }

    const [procsRes, procedimentosDefRes, pacientesDefRes] = await Promise.all([
      procsQuery,
      supabase.from('procedimentos').select('id, nome'),
      supabase.from('pacientes').select('id, nome'),
    ]);

    const procsRaw = procsRes.data ?? [];
    const procsDefMap = new Map((procedimentosDefRes.data ?? []).map((p) => [p.id, p.nome]));
    const pacsDefMap = new Map((pacientesDefRes.data ?? []).map((p) => [p.id, p.nome]));

    // ── 4. Despesas ──────────────────────────────────────────────────────
    let despesasQuery = supabase
      .from('despesas')
      .select('id, descricao, valor, status, categoria, created_at, data_vencimento, data_pagamento, user_id')
      .order('created_at', { ascending: false });

    if (dateRange) {
      despesasQuery = despesasQuery
        .gte('created_at', dateRange.startISO)
        .lte('created_at', dateRange.endISO);
    }

    if (filters.status !== 'todos') {
      if (filters.status === 'pago') {
        despesasQuery = despesasQuery.in('status', ['pago', 'paga', 'concluido']);
      } else if (filters.status === 'pendente') {
        despesasQuery = despesasQuery.in('status', ['pendente', null as unknown as string]);
      } else if (filters.status === 'vencido') {
        const hoje = new Date().toISOString().split('T')[0];
        despesasQuery = despesasQuery
          .lt('data_vencimento', hoje)
          .in('status', ['pendente', null as unknown as string]);
      }
    }

    // Se estiver filtrando por um profissional específico, busca apenas despesas criadas por ele
    if (targetProfissionalId) {
      despesasQuery = despesasQuery.eq('user_id', targetProfissionalId);
    }

    const { data: despesasRaw, error: despesasError } = await despesasQuery;

    if (despesasError) {
      console.error('[financeiro.fetchLancamentosFinanceiros] despesas:', despesasError.message);
    }

    // ── 5. Normaliza e Monta Lançamentos ─────────────────────────────────
    const hoje = new Date().toISOString().split('T')[0];

    const lancamentosReceitas: LancamentoFinanceiro[] = (receitasRaw ?? []).map((r) => ({
      id: r.id,
      data: r.created_at,
      descricao: r.descricao ?? 'Receita',
      categoria: r.tipo_receituario ?? 'Receita',
      forma: r.observacoes || 'Pix / Boleto',
      valor: Number(r.valor ?? 0),
      tipo: 'entrada' as const,
      status: r.status ?? 'pendente',
      profissional_id: r.profissional_id ?? null,
      profissional_nome: r.profissional_id ? (profisMap[r.profissional_id] ?? null) : null,
      origem: 'receita' as const,
    }));

    const lancamentosProcs: LancamentoFinanceiro[] = procsRaw.map((p) => {
      const procNome = (p.procedimento_id && procsDefMap.get(p.procedimento_id)) || 'Procedimento Clínico';
      const pacNome = (p.paciente_id && pacsDefMap.get(p.paciente_id)) || 'Paciente';
      const profNome = p.dentista_id ? (profisMap[p.dentista_id] ?? null) : null;

      return {
        id: p.id,
        data: p.data_realizacao || p.created_at,
        descricao: `${procNome} - ${pacNome}`,
        categoria: 'Procedimento',
        forma: 'Pix / Cartão',
        valor: Number(p.valor_cobrado ?? 0),
        tipo: 'entrada' as const,
        status: 'pago',
        profissional_id: p.dentista_id ?? null,
        profissional_nome: profNome,
        origem: 'procedimento' as const,
      };
    });

    const lancamentosDespesas: LancamentoFinanceiro[] = (despesasRaw ?? []).map((d) => {
      const vencido =
        d.data_vencimento &&
        d.data_vencimento < hoje &&
        (d.status ?? 'pendente') === 'pendente';

      return {
        id: d.id,
        data: d.created_at,
        descricao: d.descricao ?? 'Despesa',
        categoria: d.categoria ?? 'Despesa Fixa',
        forma: 'Boleto',
        valor: Number(d.valor ?? 0),
        tipo: 'saida' as const,
        status: vencido ? 'vencido' : (d.status ?? 'pendente'),
        profissional_id: d.user_id ?? null,
        profissional_nome: d.user_id ? (profisMap[d.user_id] ?? null) : null,
        origem: 'despesa' as const,
      };
    });

    let lancamentos = [...lancamentosReceitas, ...lancamentosProcs, ...lancamentosDespesas].sort(
      (a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()
    );

    // ── 6. Filtro de busca textual ─────────────────────────────────────────
    if (filters.busca.trim()) {
      const termo = filters.busca.toLowerCase();
      lancamentos = lancamentos.filter(
        (l) =>
          l.descricao.toLowerCase().includes(termo) ||
          l.categoria.toLowerCase().includes(termo) ||
          (l.profissional_nome ?? '').toLowerCase().includes(termo)
      );
    }

    // ── 7. Calcula KPIs ───────────────────────────────────────────────────
    const entradasReceita = lancamentos.filter(
      (l) => l.tipo === 'entrada' && l.origem === 'receita',
    );
    const entradasProducao = lancamentos.filter(
      (l) => l.tipo === 'entrada' && l.origem === 'procedimento',
    );
    const todasSaidas = lancamentos.filter((l) => l.tipo === 'saida');

    const faturamentoTotal = entradasReceita.reduce((s, r) => s + r.valor, 0);
    const totalRecebido = calcularReceitaRecebida(
      entradasReceita.map((r) => ({ valor: r.valor, status: r.status })),
    );
    const producaoTotal = calcularProducaoTotal(
      entradasProducao.map((r) => ({ valor_cobrado: r.valor })),
    );
    const aReceber = entradasReceita
      .filter((r) => !isReceitaPaga(r.status))
      .reduce((s, r) => s + r.valor, 0);
    const inadimplencia = entradasReceita
      .filter((r) => {
        const created = new Date(r.data);
        const diff = (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24);
        return diff > 30 && !isReceitaPaga(r.status);
      })
      .reduce((s, r) => s + r.valor, 0);
    const despesasPeriodo = todasSaidas.reduce((s, d) => s + d.valor, 0);

    const kpis: KpisFinanceiro = {
      faturamentoTotal,
      totalRecebido,
      producaoTotal,
      aReceber,
      inadimplencia,
      despesasPeriodo,
    };

    return { success: true, data: lancamentos, kpis };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.fetchLancamentosFinanceiros] Exceção:', msg);
    return {
      success: false,
      data: [],
      kpis: emptyKpis,
      error: msg,
    };
  }
}

// ─── Action: Buscar Profissionais para o <select> ──────────────────────────

export async function fetchProfissionaisSelect(): Promise<ProfissionaisResult> {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, data: [], error: 'Não autorizado.' };
    }

    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, nome')
      .order('nome', { ascending: true });

    if (error) {
      console.error('[financeiro.fetchProfissionaisSelect] Erro:', error.message);
      return { success: false, data: [], error: error.message };
    }

    return { success: true, data: (data ?? []) as ProfissionalSelectItem[] };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.fetchProfissionaisSelect] Exceção:', msg);
    return { success: false, data: [], error: msg };
  }
}

// ─── Action: Criar Lançamento (Receita ou Despesa) ────────────────────────

interface NovoLancamentoData {
  tipo: 'receita' | 'despesa';
  descricao: string;
  valor: number;
  data: string; // YYYY-MM-DD
  categoria: string;
  forma_pagamento: string;
  paciente?: string;
}

export async function createLancamentoFinanceiro(
  payload: NovoLancamentoData
): Promise<{ success: boolean; error?: string }> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>;
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase, user } = { supabase: ctx.supabase, user: ctx.user };

    if (payload.tipo === 'receita') {
      const { error } = await supabase.from('receitas').insert({
        descricao: payload.descricao,
        valor: payload.valor,
        tipo_receituario: payload.categoria,
        status: 'pendente',
        profissional_id: user.id,
        observacoes: payload.forma_pagamento,
        created_at: `${payload.data}T12:00:00.000Z`,
      });
      if (error) {
        console.error('[financeiro.createLancamento] receita:', error.message);
        return { success: false, error: error.message };
      }
    } else {
      const { error } = await supabase.from('despesas').insert({
        descricao: payload.descricao,
        valor: payload.valor,
        categoria: payload.categoria,
        data_vencimento: payload.data,
        status: 'pendente',
        user_id: user.id,
      });
      if (error) {
        console.error('[financeiro.createLancamento] despesa:', error.message);
        return { success: false, error: error.message };
      }
    }

    return { success: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.createLancamento] Exceção:', msg);
    return { success: false, error: msg };
  }
}

// ─── Action: Marcar Lançamento como Pago / Recebido ────────────────────────

export async function marcarLancamentoComoPago(
  id: string,
  origem: 'receita' | 'despesa' | 'procedimento'
): Promise<{ success: boolean; error?: string }> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>;
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase } = ctx;

    if (origem === 'receita') {
      const { error } = await supabase
        .from('receitas')
        .update({ status: 'pago' })
        .eq('id', id);
      if (error) {
        console.error('[financeiro.marcarLancamentoComoPago] receita:', error.message);
        return { success: false, error: error.message };
      }
    } else if (origem === 'despesa') {
      const hoje = new Date().toISOString().split('T')[0];
      const { error } = await supabase
        .from('despesas')
        .update({ status: 'pago', data_pagamento: hoje })
        .eq('id', id);
      if (error) {
        console.error('[financeiro.marcarLancamentoComoPago] despesa:', error.message);
        return { success: false, error: error.message };
      }
    } else if (origem === 'procedimento') {
      // Procedimento registrado na produção clínica
      return { success: true };
    }

    return { success: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.marcarLancamentoComoPago] Exceção:', msg);
    return { success: false, error: msg };
  }
}

// ─── Action: Excluir Lançamento Financeiro ─────────────────────────────────

export async function deleteLancamentoFinanceiro(
  id: string,
  origem: 'receita' | 'despesa' | 'procedimento'
): Promise<{ success: boolean; error?: string }> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>;
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase } = ctx;

    if (origem === 'receita') {
      const { error } = await supabase.from('receitas').delete().eq('id', id);
      if (error) {
        console.error('[financeiro.deleteLancamento] receita:', error.message);
        return { success: false, error: error.message };
      }
    } else if (origem === 'despesa') {
      const { error } = await supabase.from('despesas').delete().eq('id', id);
      if (error) {
        console.error('[financeiro.deleteLancamento] despesa:', error.message);
        return { success: false, error: error.message };
      }
    } else if (origem === 'procedimento') {
      const { error } = await supabase.from('procedimentos_realizados').delete().eq('id', id);
      if (error) {
        console.error('[financeiro.deleteLancamento] procedimento:', error.message);
        return { success: false, error: error.message };
      }
    }

    return { success: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.deleteLancamento] Exceção:', msg);
    return { success: false, error: msg };
  }
}

// ─── Action: Editar Lançamento Financeiro ──────────────────────────────────

interface UpdateLancamentoData {
  id: string;
  origem: 'receita' | 'despesa' | 'procedimento';
  descricao: string;
  valor: number;
  data?: string; // YYYY-MM-DD
  categoria?: string;
  forma?: string;
  status?: string;
}

export async function updateLancamentoFinanceiro(
  payload: UpdateLancamentoData
): Promise<{ success: boolean; error?: string }> {
  try {
    let ctx: Awaited<ReturnType<typeof requireActiveClinic>>;
    try { ctx = await requireActiveClinic() } catch (guardErr: any) { return { success: false, error: guardErr.message } }
    const { supabase } = ctx;

    if (payload.origem === 'receita') {
      const updateData: ReceitaUpdate = {
        descricao: payload.descricao,
        valor: payload.valor,
      };
      if (payload.categoria) updateData.tipo_receituario = payload.categoria;
      if (payload.forma) updateData.observacoes = payload.forma;
      if (payload.status) updateData.status = payload.status;
      if (payload.data) updateData.created_at = `${payload.data}T12:00:00.000Z`;

      const { error } = await supabase.from('receitas').update(updateData).eq('id', payload.id);
      if (error) {
        console.error('[financeiro.updateLancamento] receita:', error.message);
        return { success: false, error: error.message };
      }
    } else if (payload.origem === 'despesa') {
      const updateData: DespesaUpdate = {
        descricao: payload.descricao,
        valor: payload.valor,
      };
      if (payload.categoria) updateData.categoria = payload.categoria;
      if (payload.status) {
        updateData.status = payload.status;
        if (payload.status === 'pago') {
          updateData.data_pagamento = new Date().toISOString().split('T')[0];
        }
      }
      if (payload.data) updateData.data_vencimento = payload.data;

      const { error } = await supabase.from('despesas').update(updateData).eq('id', payload.id);
      if (error) {
        console.error('[financeiro.updateLancamento] despesa:', error.message);
        return { success: false, error: error.message };
      }
    } else if (payload.origem === 'procedimento') {
      const updateData: ProcedimentoRealizadoUpdate = {
        valor_cobrado: payload.valor,
      };
      if (payload.data) updateData.data_realizacao = `${payload.data}T12:00:00.000Z`;

      const { error } = await supabase
        .from('procedimentos_realizados')
        .update(updateData)
        .eq('id', payload.id);
      if (error) {
        console.error('[financeiro.updateLancamento] procedimento:', error.message);
        return { success: false, error: error.message };
      }
    }

    return { success: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro desconhecido';
    console.error('[financeiro.updateLancamento] Exceção:', msg);
    return { success: false, error: msg };
  }
}
