export type ClinicSubscriptionStatus =
  | 'trial'
  | 'ativo'
  | 'inadimplente'
  | 'cancelado'
  | 'pendente'

export type ClinicOperationalCategory =
  | 'ativo'
  | 'trial'
  | 'inadimplente'
  | 'cancelado'
  | 'pendente'

export interface ClinicClassificationInput {
  status_assinatura: ClinicSubscriptionStatus | string
  ativo: boolean
}

/**
 * Classifica uma clínica em exatamente uma categoria operacional,
 * garantindo que clínicas inativas (!ativo) sejam sempre classificadas
 * como 'cancelado' (Canceladas ou Inativas) sem sobreposição com trial ativo,
 * ativo pagante ou inadimplente.
 */
export function classifyClinicOperationalStatus(
  clinic: ClinicClassificationInput
): ClinicOperationalCategory {
  if (!clinic.ativo || clinic.status_assinatura === 'cancelado') {
    return 'cancelado'
  }
  if (clinic.status_assinatura === 'ativo') {
    return 'ativo'
  }
  if (clinic.status_assinatura === 'trial') {
    return 'trial'
  }
  if (clinic.status_assinatura === 'inadimplente') {
    return 'inadimplente'
  }
  return 'pendente'
}

/**
 * Verifica se uma clínica corresponde ao filtro de status da listagem administrativa,
 * mantendo coerência exata com os indicadores do Painel Global.
 */
export function matchesClinicStatusFilter(
  clinic: ClinicClassificationInput,
  filterStatus: string
): boolean {
  if (filterStatus === 'todos') return true
  return classifyClinicOperationalStatus(clinic) === filterStatus
}

/**
 * Consolida os contadores operacionais das clínicas sem sobreposição.
 */
export function summarizeClinicsStatus(clinics: ClinicClassificationInput[]) {
  let clinicasAtivas = 0
  let clinicasTrial = 0
  let clinicasInadimplentes = 0
  let clinicasCanceladas = 0

  for (const clinic of clinics) {
    const category = classifyClinicOperationalStatus(clinic)
    if (category === 'ativo') clinicasAtivas += 1
    else if (category === 'trial') clinicasTrial += 1
    else if (category === 'inadimplente') clinicasInadimplentes += 1
    else if (category === 'cancelado') clinicasCanceladas += 1
  }

  return {
    totalClinicas: clinics.length,
    clinicasAtivas,
    clinicasTrial,
    clinicasInadimplentes,
    clinicasCanceladas,
  }
}
