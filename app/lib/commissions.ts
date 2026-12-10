export interface RegraComissao {
  procedimento_id: string | null
  dentista_id: string | null
  porcentagem: number
}

/**
 * Calcula o valor da comissão arredondado para 2 casas decimais.
 */
export function calcComissao(valor: number, taxa: number): number {
  if (!Number.isFinite(valor) || !Number.isFinite(taxa) || valor <= 0 || taxa <= 0) {
    return 0
  }
  return Math.round(valor * (taxa / 100) * 100) / 100
}

/**
 * Resolve a taxa percentual de comissão aplicável a um procedimento realizado.
 * Prioridade:
 *  1. `comissao_gerada` já persistida no registro (quando `valor > 0`)
 *  2. Regra específica do dentista para o `procedimento_id`
 *  3. `taxaPadrao` do dentista
 */
export function resolveTaxaComissao(params: {
  valor: number
  procedimentoId?: string | null
  taxaPadrao: number
  dentRegras: RegraComissao[]
  comissaoGerada?: number | null
}): number {
  const { valor, procedimentoId, taxaPadrao, dentRegras, comissaoGerada } = params

  if (comissaoGerada !== null && comissaoGerada !== undefined && valor > 0) {
    return Math.round((Number(comissaoGerada) / valor) * 10000) / 100
  }

  if (procedimentoId) {
    const regraEspecifica = dentRegras.find((r) => r.procedimento_id === procedimentoId)
    if (regraEspecifica) {
      return Number(regraEspecifica.porcentagem)
    }
  }

  return taxaPadrao
}
