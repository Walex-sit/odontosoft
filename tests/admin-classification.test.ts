import { describe, it, expect } from 'vitest'
import {
  classifyClinicOperationalStatus,
  matchesClinicStatusFilter,
  summarizeClinicsStatus,
} from '@/app/lib/admin-classification'

describe('Classificação operacional das clínicas (Painel Global)', () => {
  it('classifica clínicas ativas e pagantes apenas quando status_assinatura === "ativo" e ativo === true', () => {
    expect(classifyClinicOperationalStatus({ status_assinatura: 'ativo', ativo: true })).toBe('ativo')
    expect(classifyClinicOperationalStatus({ status_assinatura: 'ativo', ativo: false })).toBe('cancelado')
  })

  it('não contabiliza clínica inativa como trial ativo ou inadimplente', () => {
    expect(classifyClinicOperationalStatus({ status_assinatura: 'trial', ativo: true })).toBe('trial')
    expect(classifyClinicOperationalStatus({ status_assinatura: 'trial', ativo: false })).toBe('cancelado')
    expect(classifyClinicOperationalStatus({ status_assinatura: 'inadimplente', ativo: true })).toBe('inadimplente')
    expect(classifyClinicOperationalStatus({ status_assinatura: 'inadimplente', ativo: false })).toBe('cancelado')
  })

  it('classifica canceladas e inativas sem sobreposição e mantém totais coerentes', () => {
    const sample = [
      { status_assinatura: 'ativo', ativo: true },
      { status_assinatura: 'trial', ativo: true },
      { status_assinatura: 'trial', ativo: false }, // inativa -> cancelado
      { status_assinatura: 'inadimplente', ativo: true },
      { status_assinatura: 'inadimplente', ativo: false }, // inativa -> cancelado
      { status_assinatura: 'cancelado', ativo: true }, // cancelada -> cancelado
      { status_assinatura: 'cancelado', ativo: false }, // cancelada e inativa -> cancelado
    ]

    const summary = summarizeClinicsStatus(sample)
    expect(summary.totalClinicas).toBe(7)
    expect(summary.clinicasAtivas).toBe(1)
    expect(summary.clinicasTrial).toBe(1)
    expect(summary.clinicasInadimplentes).toBe(1)
    expect(summary.clinicasCanceladas).toBe(4)
    expect(
      summary.clinicasAtivas +
        summary.clinicasTrial +
        summary.clinicasInadimplentes +
        summary.clinicasCanceladas
    ).toBe(summary.totalClinicas)
  })

  it('mantém coerência entre o filtro /admin/clinicas?status=cancelado e o indicador Canceladas/Inativas', () => {
    const clinicas = [
      { id: '1', status_assinatura: 'ativo', ativo: true },
      { id: '2', status_assinatura: 'trial', ativo: false },
      { id: '3', status_assinatura: 'cancelado', ativo: true },
      { id: '4', status_assinatura: 'inadimplente', ativo: false },
    ]

    const canceladas = clinicas.filter((c) => matchesClinicStatusFilter(c, 'cancelado'))
    expect(canceladas.map((c) => c.id)).toEqual(['2', '3', '4'])
    expect(clinicas.filter((c) => matchesClinicStatusFilter(c, 'trial'))).toEqual([])
    expect(clinicas.filter((c) => matchesClinicStatusFilter(c, 'inadimplente'))).toEqual([])
    expect(clinicas.filter((c) => matchesClinicStatusFilter(c, 'todos'))).toHaveLength(4)
  })
})
