'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { ShieldCheck, Plus, Search, Pencil, Power, Users, Loader2, X } from 'lucide-react'
import {
  fetchConvenios,
  createConvenio,
  updateConvenio,
  toggleConvenioAtivo,
  vincularPacienteConvenio,
} from '@/app/actions/convenios'
import type { Convenio } from '@/app/lib/types/convenios'
import { fetchPatients } from '@/app/actions/pacientes'

export default function ConveniosPage() {
  const [convenios, setConvenios] = useState<Convenio[]>([])
  const [pacientes, setPacientes] = useState<{ id: string; nome: string; convenio?: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativos' | 'inativos'>('ativos')

  // Modal cadastro/edição
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<Convenio | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    nome: '',
    codigo_ans: '',
    cnpj: '',
    telefone: '',
    email: '',
    observacoes: '',
  })

  // Modal vincular paciente
  const [vinculoConvenio, setVinculoConvenio] = useState<Convenio | null>(null)
  const [selectedPacienteId, setSelectedPacienteId] = useState('')

  const carregarDados = useCallback(async () => {
    setLoading(true)
    const [convRes, pacRes] = await Promise.all([fetchConvenios(false), fetchPatients()])
    if (convRes.success) {
      setConvenios(convRes.data)
    } else {
      toast.error(convRes.error || 'Erro ao carregar convênios.')
    }
    if (pacRes.success) {
      setPacientes(pacRes.data as any[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  const openNew = () => {
    setEditing(null)
    setForm({ nome: '', codigo_ans: '', cnpj: '', telefone: '', email: '', observacoes: '' })
    setIsModalOpen(true)
  }

  const openEdit = (c: Convenio) => {
    setEditing(c)
    setForm({
      nome: c.nome,
      codigo_ans: c.codigo_ans || '',
      cnpj: c.cnpj || '',
      telefone: c.telefone || '',
      email: c.email || '',
      observacoes: c.observacoes || '',
    })
    setIsModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.nome.trim()) {
      toast.error('Informe o nome do convênio.')
      return
    }
    setSaving(true)
    const res = editing
      ? await updateConvenio(editing.id, form)
      : await createConvenio(form)
    setSaving(false)

    if (res.success) {
      toast.success(editing ? 'Convênio atualizado!' : 'Convênio cadastrado!')
      setIsModalOpen(false)
      carregarDados()
    } else {
      toast.error(res.error || 'Erro ao salvar convênio.')
    }
  }

  const handleToggleAtivo = async (c: Convenio) => {
    const res = await toggleConvenioAtivo(c.id, !c.ativo)
    if (res.success) {
      toast.success(c.ativo ? 'Convênio desativado.' : 'Convênio reativado.')
      carregarDados()
    } else {
      toast.error(res.error || 'Erro ao alterar status.')
    }
  }

  const handleVincular = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!vinculoConvenio || !selectedPacienteId) {
      toast.error('Selecione um paciente.')
      return
    }
    setSaving(true)
    const res = await vincularPacienteConvenio(selectedPacienteId, vinculoConvenio.id)
    setSaving(false)
    if (res.success) {
      toast.success('Paciente vinculado ao convênio!')
      setVinculoConvenio(null)
      setSelectedPacienteId('')
      carregarDados()
    } else {
      toast.error(res.error || 'Erro ao vincular paciente.')
    }
  }

  const filtrados = convenios.filter((c) => {
    const matchStatus =
      filtroStatus === 'todos' || (filtroStatus === 'ativos' ? c.ativo : !c.ativo)
    const matchBusca =
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      (c.codigo_ans || '').toLowerCase().includes(busca.toLowerCase())
    return matchStatus && matchBusca
  })

  return (
    <div className="flex flex-col h-full bg-[var(--bg-base)] overflow-y-auto">
      <header className="p-8 bg-[var(--bg-surface)] border-b border-[var(--border)] shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Convênios Odontológicos
            </h1>
            <p className="text-sm font-semibold text-[var(--text-muted)] mt-1">
              Cadastro, consulta e vínculo de pacientes aos convênios da clínica
            </p>
          </div>
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-4 py-2.5 bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] rounded-xl text-sm font-bold shadow-sm transition-colors"
          >
            <Plus className="h-4 w-4" /> Novo Convênio
          </button>
        </div>
      </header>

      <main className="flex-1 p-8 max-w-7xl mx-auto w-full space-y-6">
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-4 shadow-sm flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-center gap-2 bg-[var(--bg-base)] rounded-xl px-3 py-2 flex-1 min-w-48">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou código ANS..."
              className="bg-transparent outline-none text-sm text-[var(--text-secondary)] w-full font-medium"
            />
          </div>
          <div className="flex gap-2">
            {(['ativos', 'inativos', 'todos'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFiltroStatus(s)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize ${
                  filtroStatus === s
                    ? 'bg-[var(--primary-fill)] text-[var(--on-primary)]'
                    : 'bg-[var(--bg-base)] text-[var(--text-secondary)]'
                }`}
              >
                {s === 'ativos' ? 'Ativos' : s === 'inativos' ? 'Inativos' : 'Todos'}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[var(--primary)] mb-3" />
              <p className="text-sm font-semibold text-[var(--text-muted)]">Carregando convênios...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-base)] border-b border-[var(--border)]">
                  <tr>
                    {['Convênio', 'Registro ANS', 'Telefone', 'E-mail', 'Status', 'Ações'].map((h) => (
                      <th
                        key={h}
                        className="px-5 py-3.5 text-left text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filtrados.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--bg-base)] transition-colors">
                      <td className="px-5 py-3.5 font-bold text-[var(--text-primary)]">{c.nome}</td>
                      <td className="px-5 py-3.5 text-[var(--text-secondary)]">{c.codigo_ans || '—'}</td>
                      <td className="px-5 py-3.5 text-[var(--text-secondary)]">{c.telefone || '—'}</td>
                      <td className="px-5 py-3.5 text-[var(--text-secondary)]">{c.email || '—'}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            c.ativo ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {c.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 flex items-center gap-2">
                        <button
                          onClick={() => openEdit(c)}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-base)] text-[var(--text-secondary)]"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            setVinculoConvenio(c)
                            setSelectedPacienteId('')
                          }}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-base)] text-[var(--primary)]"
                          title="Vincular paciente"
                        >
                          <Users className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleToggleAtivo(c)}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-base)] text-amber-600"
                          title={c.ativo ? 'Desativar' : 'Reativar'}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtrados.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-[var(--text-muted)] font-semibold">
                        Nenhum convênio encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-[var(--bg-surface)] rounded-[24px] shadow-xl w-full max-w-md border border-[var(--border)] overflow-hidden">
            <div className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-base)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {editing ? 'Editar Convênio' : 'Novo Convênio'}
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 rounded-full text-[var(--text-muted)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3">
              <input
                required
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                placeholder="Nome do convênio *"
                className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={form.codigo_ans}
                  onChange={(e) => setForm({ ...form, codigo_ans: e.target.value })}
                  placeholder="Código ANS"
                  className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
                />
                <input
                  value={form.cnpj}
                  onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
                  placeholder="CNPJ"
                  className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={form.telefone}
                  onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                  placeholder="Telefone"
                  className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
                />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="E-mail"
                  className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
                />
              </div>
              <textarea
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                placeholder="Observações"
                rows={2}
                className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-[var(--text-secondary)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-[var(--primary-fill)] text-[var(--on-primary)] disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {vinculoConvenio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-[var(--bg-surface)] rounded-[24px] shadow-xl w-full max-w-md border border-[var(--border)] overflow-hidden">
            <div className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-base)]">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Vincular Paciente — {vinculoConvenio.nome}
              </h2>
              <button onClick={() => setVinculoConvenio(null)} className="p-1.5 rounded-full text-[var(--text-muted)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleVincular} className="p-5 space-y-4">
              <select
                required
                value={selectedPacienteId}
                onChange={(e) => setSelectedPacienteId(e.target.value)}
                className="w-full border border-[var(--border)] rounded-xl px-3 py-2 text-sm bg-[var(--bg-base)]"
              >
                <option value="">Selecione o paciente...</option>
                {pacientes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} {p.convenio ? `(Atual: ${p.convenio})` : ''}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVinculoConvenio(null)}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-[var(--text-secondary)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-[var(--primary-fill)] text-[var(--on-primary)] disabled:opacity-60"
                >
                  Vincular
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
