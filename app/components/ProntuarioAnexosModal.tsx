'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Paperclip,
  X,
  Upload,
  Eye,
  Download,
  Trash2,
  FileText,
  Image as ImageIcon,
} from 'lucide-react'
import {
  deleteProntuarioAnexo,
  getAnexoSignedUrl,
  listProntuarioAnexos,
  uploadProntuarioAnexo,
} from '@/app/actions/prontuarios-anexos'
import type { ProntuarioAnexoItem } from '@/app/lib/prontuarios-anexos-types'
import {
  ANEXO_CATEGORIAS,
  AnexoCategoria,
  formatBytes,
} from '@/app/lib/prontuarios-anexos'

interface ProntuarioAnexosModalProps {
  isOpen: boolean
  onClose: () => void
  prontuarioId: string
  pacienteId: string
  pacienteNome: string
}

export default function ProntuarioAnexosModal({
  isOpen,
  onClose,
  prontuarioId,
  pacienteId,
  pacienteNome,
}: ProntuarioAnexosModalProps) {
  const [anexos, setAnexos] = useState<ProntuarioAnexoItem[]>([])
  const [carregando, setCarregando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const [arquivo, setArquivo] = useState<File | null>(null)
  const [categoria, setCategoria] = useState<AnexoCategoria>('radiografia')
  const [descricao, setDescricao] = useState('')

  const carregarAnexos = useCallback(async () => {
    if (!prontuarioId) return
    setCarregando(true)
    setErro(null)
    const res = await listProntuarioAnexos(prontuarioId)
    if (res.success) {
      setAnexos(res.data)
    } else {
      setErro(res.error)
    }
    setCarregando(false)
  }, [prontuarioId])

  useEffect(() => {
    if (isOpen && prontuarioId) {
      carregarAnexos()
    }
  }, [isOpen, prontuarioId, carregarAnexos])

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    if (!arquivo) return

    setEnviando(true)
    setErro(null)

    const formData = new FormData()
    formData.append('file', arquivo)
    formData.append('prontuario_id', prontuarioId)
    formData.append('paciente_id', pacienteId)
    formData.append('categoria', categoria)
    if (descricao.trim()) {
      formData.append('descricao', descricao.trim())
    }

    const res = await uploadProntuarioAnexo(formData)
    if (res.success) {
      setArquivo(null)
      setDescricao('')
      await carregarAnexos()
    } else {
      setErro(res.error)
    }
    setEnviando(false)
  }

  async function handleAbrir(anexoId: string, download: boolean) {
    setErro(null)
    const res = await getAnexoSignedUrl(anexoId, download)
    if (res.success) {
      window.open(res.data.url, '_blank', 'noopener,noreferrer')
    } else {
      setErro(res.error)
    }
  }

  async function handleExcluir(anexoId: string) {
    if (!confirm('Deseja realmente excluir este anexo clínico?')) return
    setErro(null)
    const res = await deleteProntuarioAnexo(anexoId)
    if (res.success) {
      await carregarAnexos()
    } else {
      setErro(res.error)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] shadow-xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Anexos Clínicos do Prontuário
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Paciente: {pacienteNome}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Fechar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {erro && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {erro}
            </div>
          )}

          <form
            onSubmit={handleUpload}
            className="rounded-md border border-[var(--border)] p-4 space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
              Novo Anexo (PDF, JPEG, PNG ou WebP — máx. 10 MB)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Categoria
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as AnexoCategoria)}
                  className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-md text-xs text-[var(--text-primary)]"
                >
                  {Object.entries(ANEXO_CATEGORIAS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Arquivo
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setArquivo(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[var(--text-secondary)] file:mr-2 file:py-1.5 file:px-3 file:rounded file:border file:border-[var(--border)] file:text-xs file:font-semibold file:bg-[var(--bg-surface)] file:text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Radiografia panorâmica inicial"
                maxLength={500}
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-md text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!arquivo || enviando}
                className="inline-flex items-center gap-1.5 bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] disabled:bg-[var(--border-medium)] text-[var(--on-primary)] px-4 py-2 rounded-md text-xs font-bold transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                {enviando ? 'Enviando...' : 'Anexar Documento'}
              </button>
            </div>
          </form>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] mb-2">
              Documentos Anexados ({anexos.length})
            </h3>

            {carregando ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">
                Carregando anexos...
              </p>
            ) : anexos.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center border border-dashed border-[var(--border)] rounded-md">
                Nenhum anexo clínico vinculado a este prontuário.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
                {anexos.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {item.mime_type === 'application/pdf' ? (
                        <FileText className="h-4 w-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {item.nome_original}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          {ANEXO_CATEGORIAS[item.categoria]} •{' '}
                          {formatBytes(item.tamanho_bytes)} •{' '}
                          {new Date(item.created_at).toLocaleDateString('pt-BR')}
                        </p>
                        {item.descricao && (
                          <p className="text-[var(--text-secondary)] mt-0.5">
                            {item.descricao}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAbrir(item.id, false)}
                        className="p-1.5 rounded hover:bg-[var(--border)]/40 text-[var(--text-secondary)]"
                        title="Visualizar"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAbrir(item.id, true)}
                        className="p-1.5 rounded hover:bg-[var(--border)]/40 text-[var(--text-secondary)]"
                        title="Baixar"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluir(item.id)}
                        className="p-1.5 rounded hover:bg-red-500/10 text-red-500"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
