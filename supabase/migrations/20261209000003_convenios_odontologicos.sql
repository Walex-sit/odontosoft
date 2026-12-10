-- Migration: Módulo de Convênios Odontológicos
-- Criada localmente; não executar automaticamente em produção.

CREATE TABLE IF NOT EXISTS public.convenios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  codigo_ans text,
  cnpj text,
  telefone text,
  email text,
  observacoes text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_convenios_clinica_ativo
  ON public.convenios (clinica_id, ativo, nome);

ALTER TABLE public.pacientes
  ADD COLUMN IF NOT EXISTS convenio_id uuid REFERENCES public.convenios(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pacientes_convenio_id
  ON public.pacientes (convenio_id);

ALTER TABLE public.convenios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "convenios_select_clinica" ON public.convenios;
CREATE POLICY "convenios_select_clinica"
  ON public.convenios
  FOR SELECT
  USING (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "convenios_insert_clinica" ON public.convenios;
CREATE POLICY "convenios_insert_clinica"
  ON public.convenios
  FOR INSERT
  WITH CHECK (
    clinica_id IN (
      SELECT up.clinica_id FROM public.user_profiles up WHERE up.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "convenios_update_clinica" ON public.convenios;
CREATE POLICY "convenios_update_clinica"
  ON public.convenios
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
