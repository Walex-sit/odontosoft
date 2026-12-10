-- Migration: Fila de Espera da Agenda para Reagendamentos
-- Criada localmente; não executar automaticamente em produção.

CREATE TABLE IF NOT EXISTS public.agenda_fila_espera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  dentista_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  procedimento text,
  prioridade text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa', 'normal', 'alta', 'urgente')),
  preferencia_periodo text NOT NULL DEFAULT 'qualquer' CHECK (preferencia_periodo IN ('manha', 'tarde', 'noite', 'qualquer')),
  observacoes text,
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'agendado', 'cancelado')),
  agendamento_id uuid REFERENCES public.agendamentos(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agenda_fila_espera_clinica_status
  ON public.agenda_fila_espera (clinica_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_agenda_fila_espera_paciente
  ON public.agenda_fila_espera (paciente_id);

ALTER TABLE public.agenda_fila_espera ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agenda_fila_espera_select_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_select_clinica"
  ON public.agenda_fila_espera
  FOR SELECT
  USING (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "agenda_fila_espera_insert_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_insert_clinica"
  ON public.agenda_fila_espera
  FOR INSERT
  WITH CHECK (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "agenda_fila_espera_update_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_update_clinica"
  ON public.agenda_fila_espera
  FOR UPDATE
  USING (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  )
  WITH CHECK (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "agenda_fila_espera_delete_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_delete_clinica"
  ON public.agenda_fila_espera
  FOR DELETE
  USING (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );
