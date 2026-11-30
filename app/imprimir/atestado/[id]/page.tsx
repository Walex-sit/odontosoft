'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '../../../lib/supabaseClient'
import type { ClinicaSettings } from '../../../lib/clinica-types'

interface Atestado {
  id: string
  created_at: string
  data_inicio: string
  dias_afastamento: number
  motivo: string
  cid: string | null
  cid_descricao: string | null
  pacientes?: {
    nome: string
    cpf_mascarado: string | null
  } | null
  profiles?: {
    nome: string
    especialidade: string | null
  } | null
}

export default function ImprimirAtestado() {
  const params = useParams()
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : ''
  const [atestado, setAtestado] = useState<Atestado | null>(null)
  const [clinica, setClinica] = useState<ClinicaSettings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchData() {
      if (!id) return

      // Buscar Clínica
      const { data: clinicaData } = await supabase
        .from('clinica_settings')
        .select('*')
        .limit(1)
        .maybeSingle()
      
      setClinica(clinicaData)

      // Buscar Atestado
      const { data: atestadoData } = await supabase
        .from('atestados')
        .select(`
          *,
          pacientes (nome, cpf_mascarado),
          profiles:profissional_id (nome, especialidade)
        `)
        .eq('id', id)
        .maybeSingle()

      if (atestadoData) {
        setAtestado(atestadoData as unknown as Atestado)
      }

      setLoading(false)

      // Após carregar, dispara o print
      setTimeout(() => {
        window.print()
      }, 500)
    }

    fetchData()
  }, [id])

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen text-[var(--text-muted)]">Preparando documento...</div>
  }

  if (!atestado) {
    return <div className="flex items-center justify-center min-h-screen text-red-500">Atestado não encontrado.</div>
  }

  const dataAtestado = new Date(atestado.created_at)
  const dataFormatada = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(dataAtestado)
  
  // Tratar a data de início (pode vir no formato YYYY-MM-DD)
  const [ano, mes, dia] = (atestado.data_inicio || '').split('-')
  const dataInicioFormatada = dia && mes && ano ? `${dia}/${mes}/${ano}` : atestado.data_inicio

  return (
    <div className="bg-white min-h-screen w-full text-[var(--text-primary)] print:bg-white p-8 max-w-[210mm] mx-auto print:p-0 print:m-0 flex flex-col">
      
      {/* CABEÇALHO */}
      <header className="flex flex-col items-center justify-center text-center border-b-2 border-[var(--border)] pb-6 mb-12 mt-4 print:mt-0">
        {clinica?.logo_url && (
          <img 
            src={clinica.logo_url} 
            alt="Logo da Clínica" 
            className="h-20 object-contain mb-4" 
            crossOrigin="anonymous" 
          />
        )}
        <h1 className="text-2xl font-bold text-[var(--text-primary)] uppercase tracking-wide">
          {clinica?.nome_exibido || clinica?.nome || 'Clínica Odontológica'}
        </h1>
        <div className="text-sm text-[var(--text-muted)] mt-1 flex flex-col items-center gap-1">
          {clinica?.endereco && <span>{clinica.endereco}</span>}
          <div className="flex gap-4">
            {clinica?.telefone && <span>Tel: {clinica.telefone}</span>}
            {clinica?.cnpj && <span>CNPJ: {clinica.cnpj}</span>}
          </div>
        </div>
      </header>

      {/* TÍTULO */}
      <div className="text-center mb-16">
        <h2 className="text-2xl font-bold text-[var(--text-primary)] uppercase tracking-widest border-b-2 border-[var(--border)] inline-block pb-1">
          Atestado Odontológico
        </h2>
      </div>

      {/* CORPO DO ATESTADO */}
      <section className="mb-12 flex-1 text-lg leading-relaxed text-justify px-4">
        <p className="indent-8">
          Atesto para os devidos fins que o(a) paciente <strong className="uppercase">{atestado.pacientes?.nome || 'Paciente'}</strong>
          {atestado.pacientes?.cpf_mascarado ? `, inscrito(a) no CPF sob o nº ${atestado.pacientes.cpf_mascarado}` : ''}, foi submetido(a) a tratamento odontológico
          nesta data e necessita de <strong>{atestado.dias_afastamento}</strong> {atestado.dias_afastamento === 1 ? 'dia' : 'dias'} de repouso
          a partir de <strong>{dataInicioFormatada}</strong>, por motivo de {atestado.motivo}.
        </p>
        
        {atestado.cid && (
          <p className="mt-8 font-medium">
            CID-10: {atestado.cid} {atestado.cid_descricao ? `- ${atestado.cid_descricao}` : ''}
          </p>
        )}
      </section>

      {/* RODAPÉ */}
      <footer className="mt-auto pt-20 pb-8">
        <div className="text-center text-[var(--text-secondary)] mb-16">
          Local e Data: ____________________________, {dataFormatada}
        </div>
        
        <div className="flex flex-col items-center justify-center">
          <div className="w-80 border-t border-[var(--border)] mb-2"></div>
          <div className="font-bold text-[var(--text-primary)] text-lg">{atestado.profiles?.nome || 'Dr(a).'}</div>
          {atestado.profiles?.especialidade && (
            <div className="text-base text-[var(--text-muted)]">{atestado.profiles.especialidade}</div>
          )}
        </div>
      </footer>
      
      {/* Oculto na impressão */}
      <div className="fixed top-4 right-4 print:hidden">
        <button 
          onClick={() => window.print()} 
          className="bg-[var(--primary-fill)] hover:bg-[var(--primary-fill)] text-[var(--on-primary)] px-4 py-2 rounded-lg shadow-lg font-medium transition-colors"
        >
          Imprimir Novamente
        </button>
      </div>

    </div>
  )
}
