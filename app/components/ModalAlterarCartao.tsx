'use client'

import { X, ShieldAlert } from 'lucide-react'

interface ModalAlterarCartaoProps {
  isOpen: boolean
  onClose: () => void
}

export default function ModalAlterarCartao({ isOpen, onClose }: ModalAlterarCartaoProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-surface)] w-full max-w-[420px] p-6 rounded-xl border border-[var(--border)] shadow-md flex flex-col relative"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[var(--text-primary)] font-bold text-lg">Atualizar Método de Pagamento</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors bg-[var(--bg-surface)] p-1.5 rounded-md hover:bg-[var(--border-medium)] border border-[var(--border)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-sm text-[var(--text-primary)]">
          <ShieldAlert className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Gestão de pagamento indisponível nesta versão</p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Por segurança e conformidade PCI-DSS, dados de cartão não são coletados diretamente nesta interface. A atualização de método de pagamento será disponibilizada exclusivamente via Portal Seguro do Stripe quando a cobrança online estiver habilitada.
            </p>
          </div>
        </div>

        <div className="pt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[var(--primary-fill)] hover:bg-[var(--primary-fill-hover)] text-[var(--on-primary)] rounded-md text-sm font-semibold transition-colors"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}
