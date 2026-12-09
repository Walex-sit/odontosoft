-- =============================================================================
-- Migration local: Disponibilidade dos Profissionais e Bloqueios/Ausências
-- Data: 2026-12-07
-- Status: NÃO APLICADA AO BANCO REMOTO
--
-- Objetivo:
--   Criar a estrutura para gestão de grade semanal de atendimento, intervalos
--   de almoço, bloqueios de horário, férias e ausências dos profissionais,
--   com isolamento por clinica_id, integridade de horários e RLS por papel.
-- =============================================================================

-- 1. Tabela de disponibilidade semanal por profissional e clínica
CREATE TABLE IF NOT EXISTS public.profissionais_disponibilidade (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  profissional_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  ativo boolean NOT NULL DEFAULT true,
  hora_inicio time NOT NULL,
  hora_fim time NOT NULL,
  almoco_inicio time NULL,
  almoco_fim time NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profissionais_disponibilidade_unique_dia UNIQUE (clinica_id, profissional_id, dia_semana),
  CONSTRAINT profissionais_disponibilidade_horario_valido CHECK (hora_inicio < hora_fim),
  CONSTRAINT profissionais_disponibilidade_almoco_valido CHECK (
    (almoco_inicio IS NULL AND almoco_fim IS NULL)
    OR (
      almoco_inicio IS NOT NULL
      AND almoco_fim IS NOT NULL
      AND almoco_inicio < almoco_fim
      AND almoco_inicio >= hora_inicio
      AND almoco_fim <= hora_fim
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_profissionais_disp_clinica_prof
  ON public.profissionais_disponibilidade (clinica_id, profissional_id, dia_semana);

-- 2. Tabela de bloqueios, férias e ausências
CREATE TABLE IF NOT EXISTS public.profissionais_bloqueios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  profissional_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('bloqueio', 'ferias', 'ausencia')),
  data_inicio date NOT NULL,
  data_fim date NOT NULL,
  hora_inicio time NULL,
  hora_fim time NULL,
  motivo text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profissionais_bloqueios_datas_validas CHECK (data_inicio <= data_fim),
  CONSTRAINT profissionais_bloqueios_horario_valido CHECK (
    (hora_inicio IS NULL AND hora_fim IS NULL)
    OR (
      hora_inicio IS NOT NULL
      AND hora_fim IS NOT NULL
      AND hora_inicio < hora_fim
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_profissionais_bloqueios_clinica_prof_data
  ON public.profissionais_bloqueios (clinica_id, profissional_id, data_inicio, data_fim);

-- 3. Trigger de updated_at
CREATE OR REPLACE FUNCTION public.set_profissionais_disp_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profissionais_disponibilidade_updated_at ON public.profissionais_disponibilidade;
CREATE TRIGGER trg_profissionais_disponibilidade_updated_at
  BEFORE UPDATE ON public.profissionais_disponibilidade
  FOR EACH ROW
  EXECUTE FUNCTION public.set_profissionais_disp_updated_at();

DROP TRIGGER IF EXISTS trg_profissionais_bloqueios_updated_at ON public.profissionais_bloqueios;
CREATE TRIGGER trg_profissionais_bloqueios_updated_at
  BEFORE UPDATE ON public.profissionais_bloqueios
  FOR EACH ROW
  EXECUTE FUNCTION public.set_profissionais_disp_updated_at();

-- 4. Habilitar RLS
ALTER TABLE public.profissionais_disponibilidade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profissionais_bloqueios ENABLE ROW LEVEL SECURITY;

-- 5. Políticas RLS para profissionais_disponibilidade
-- SELECT: super_admin (ou contexto ativo) e papéis da agenda da mesma clínica (exclui financeiro)
DROP POLICY IF EXISTS "prof_disp_select" ON public.profissionais_disponibilidade;
CREATE POLICY "prof_disp_select"
  ON public.profissionais_disponibilidade
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
          )
        )
    )
  );

-- INSERT/UPDATE/DELETE: super_admin, admin_clinica, admin (da clínica) ou dentista (apenas própria grade)
DROP POLICY IF EXISTS "prof_disp_insert" ON public.profissionais_disponibilidade;
CREATE POLICY "prof_disp_insert"
  ON public.profissionais_disponibilidade
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
            AND profissionais_disponibilidade.profissional_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "prof_disp_update" ON public.profissionais_disponibilidade;
CREATE POLICY "prof_disp_update"
  ON public.profissionais_disponibilidade
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
            AND profissionais_disponibilidade.profissional_id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
            AND profissionais_disponibilidade.profissional_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "prof_disp_delete" ON public.profissionais_disponibilidade;
CREATE POLICY "prof_disp_delete"
  ON public.profissionais_disponibilidade
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_disponibilidade.clinica_id
            AND profissionais_disponibilidade.profissional_id = auth.uid()
          )
        )
    )
  );

-- 6. Políticas RLS para profissionais_bloqueios
DROP POLICY IF EXISTS "prof_bloq_select" ON public.profissionais_bloqueios;
CREATE POLICY "prof_bloq_select"
  ON public.profissionais_bloqueios
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = profissionais_bloqueios.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "prof_bloq_insert" ON public.profissionais_bloqueios;
CREATE POLICY "prof_bloq_insert"
  ON public.profissionais_bloqueios
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_bloqueios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_bloqueios.clinica_id
            AND profissionais_bloqueios.profissional_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "prof_bloq_update" ON public.profissionais_bloqueios;
CREATE POLICY "prof_bloq_update"
  ON public.profissionais_bloqueios
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_bloqueios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_bloqueios.clinica_id
            AND profissionais_bloqueios.profissional_id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_bloqueios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_bloqueios.clinica_id
            AND profissionais_bloqueios.profissional_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "prof_bloq_delete" ON public.profissionais_bloqueios;
CREATE POLICY "prof_bloq_delete"
  ON public.profissionais_bloqueios
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = profissionais_bloqueios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = profissionais_bloqueios.clinica_id
            AND profissionais_bloqueios.profissional_id = auth.uid()
          )
        )
    )
  );
