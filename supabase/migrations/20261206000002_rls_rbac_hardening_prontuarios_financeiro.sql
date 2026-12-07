-- =============================================================================
-- Migration local de endurecimento RLS por papel (RBAC no PostgreSQL)
-- Data: 2026-12-06
-- Status: NÃO APLICADA AO BANCO REMOTO (preparada para validação em staging/local)
--
-- Objetivo:
--   Garantir defesa em profundidade no PostgreSQL (PostgREST / chamadas diretas)
--   alinhando as políticas RLS à matriz de permissões da aplicação, sem remover
--   nem enfraquecer as políticas existentes de isolamento por clinica_id.
--
-- Estratégia:
--   Uso de políticas AS RESTRICTIVE, que atuam em conjunto (AND) com as
--   políticas PERMISSIVE já existentes de isolamento multi-tenant.
-- =============================================================================

-- 1. PRONTUÁRIOS: restringe SELECT, INSERT e UPDATE a papéis clínicos/admin
--    Bloqueia recepcao e financeiro mesmo em chamadas diretas ao PostgREST.
DROP POLICY IF EXISTS "rbac_restrictive_prontuarios_select" ON public.prontuarios;
CREATE POLICY "rbac_restrictive_prontuarios_select"
  ON public.prontuarios
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_prontuarios_insert" ON public.prontuarios;
CREATE POLICY "rbac_restrictive_prontuarios_insert"
  ON public.prontuarios
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
    )
  );

DROP POLICY IF EXISTS "prontuarios_update_rascunho_apenas" ON public.prontuarios;
CREATE POLICY "prontuarios_update_rascunho_apenas"
  ON public.prontuarios
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (
    finalizado = false
    AND clinica_id = public.get_my_clinica_id()
  )
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
  );

DROP POLICY IF EXISTS "rbac_restrictive_prontuarios_update" ON public.prontuarios;
CREATE POLICY "rbac_restrictive_prontuarios_update"
  ON public.prontuarios
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    finalizado = false
    AND EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND (
          up.role::text = 'super_admin'
          OR (
            up.role::text IN ('admin_clinica', 'admin')
            AND up.clinica_id = prontuarios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = prontuarios.clinica_id
            AND prontuarios.dentista_id = auth.uid()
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
            AND up.clinica_id = prontuarios.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = prontuarios.clinica_id
            AND prontuarios.dentista_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_prontuarios_delete" ON public.prontuarios;
CREATE POLICY "rbac_restrictive_prontuarios_delete"
  ON public.prontuarios
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (false);

-- 2. TABELAS FINANCEIRAS (receitas, despesas, procedimentos_realizados):
--    Restringe acesso a super_admin, admin_clinica, admin e financeiro.
--    Bloqueia dentista e recepcao em chamadas diretas ao PostgREST.
DROP POLICY IF EXISTS "rbac_permissive_receitas_insert_financeiro" ON public.receitas;
CREATE POLICY "rbac_permissive_receitas_insert_financeiro"
  ON public.receitas
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'financeiro')
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_receitas_all" ON public.receitas;
CREATE POLICY "rbac_restrictive_receitas_all"
  ON public.receitas
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'financeiro')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'financeiro')
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_despesas_all" ON public.despesas;
CREATE POLICY "rbac_restrictive_despesas_all"
  ON public.despesas
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'financeiro')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = auth.uid()
        AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'financeiro')
    )
  );

-- 3. PROCEDIMENTOS REALIZADOS:
--    Separação entre acesso financeiro (sem paciente_id) e acesso clínico:
--    - Revoga SELECT direto de paciente_id para PUBLIC, anon e authenticated (PostgREST).
--    - Dentistas consultam apenas seus próprios procedimentos e indicadores (somente SELECT; sem UPDATE).
--    - INSERT e DELETE físicos bloqueados para authenticated (sem fluxo de INSERT local; preservação de histórico e comissões).
--    - Recepção permanece bloqueada em todas as operações.
DROP POLICY IF EXISTS "rbac_restrictive_procedimentos_realizados_all" ON public.procedimentos_realizados;

REVOKE ALL ON public.procedimentos_realizados FROM PUBLIC;
REVOKE ALL ON public.procedimentos_realizados FROM anon;
REVOKE ALL ON public.procedimentos_realizados FROM authenticated;
REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM PUBLIC;
REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM anon;
REVOKE SELECT (paciente_id) ON public.procedimentos_realizados FROM authenticated;

GRANT SELECT (
  id,
  clinica_id,
  dentista_id,
  procedimento_id,
  valor_cobrado,
  comissao_gerada,
  data_realizacao,
  created_at
) ON public.procedimentos_realizados TO authenticated;
GRANT UPDATE ON public.procedimentos_realizados TO authenticated;

DROP POLICY IF EXISTS "rbac_restrictive_procedimentos_realizados_select" ON public.procedimentos_realizados;
CREATE POLICY "rbac_restrictive_procedimentos_realizados_select"
  ON public.procedimentos_realizados
  AS RESTRICTIVE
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
            up.role::text IN ('admin_clinica', 'admin', 'financeiro')
            AND up.clinica_id = procedimentos_realizados.clinica_id
          )
          OR (
            up.role::text = 'dentista'
            AND up.clinica_id = procedimentos_realizados.clinica_id
            AND procedimentos_realizados.dentista_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_procedimentos_realizados_insert" ON public.procedimentos_realizados;
CREATE POLICY "rbac_restrictive_procedimentos_realizados_insert"
  ON public.procedimentos_realizados
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "rbac_restrictive_procedimentos_realizados_update" ON public.procedimentos_realizados;
CREATE POLICY "rbac_restrictive_procedimentos_realizados_update"
  ON public.procedimentos_realizados
  AS RESTRICTIVE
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
            up.role::text IN ('admin_clinica', 'admin', 'financeiro')
            AND up.clinica_id = procedimentos_realizados.clinica_id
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
            up.role::text IN ('admin_clinica', 'admin', 'financeiro')
            AND up.clinica_id = procedimentos_realizados.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_procedimentos_realizados_delete" ON public.procedimentos_realizados;
CREATE POLICY "rbac_restrictive_procedimentos_realizados_delete"
  ON public.procedimentos_realizados
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (false);

-- 4. TRIGGER DE PROTEÇÃO DE CAMPOS EM procedimentos_realizados (UPDATE):
--    Impede que dentistas alterem valores financeiros ou autoria/clínica,
--    e impede que financeiro altere vínculos clínicos (paciente_id, dentista_id, procedimento_id).
CREATE OR REPLACE FUNCTION public.enforce_procedimentos_realizados_update_rbac()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado.';
  END IF;

  SELECT up.role::text
    INTO v_role
    FROM public.user_profiles up
   WHERE up.id = auth.uid();

  IF v_role = 'dentista' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.paciente_id IS DISTINCT FROM OLD.paciente_id
       OR NEW.procedimento_id IS DISTINCT FROM OLD.procedimento_id
       OR NEW.dentista_id IS DISTINCT FROM OLD.dentista_id
       OR NEW.clinica_id IS DISTINCT FROM OLD.clinica_id
       OR NEW.valor_cobrado IS DISTINCT FROM OLD.valor_cobrado
       OR NEW.comissao_gerada IS DISTINCT FROM OLD.comissao_gerada
       OR NEW.data_realizacao IS DISTINCT FROM OLD.data_realizacao THEN
      RAISE EXCEPTION 'Dentistas não podem alterar identificadores, vínculos clínicos, valores financeiros, comissão ou autoria do procedimento.';
    END IF;
  ELSIF v_role = 'financeiro' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.paciente_id IS DISTINCT FROM OLD.paciente_id
       OR NEW.procedimento_id IS DISTINCT FROM OLD.procedimento_id
       OR NEW.dentista_id IS DISTINCT FROM OLD.dentista_id
       OR NEW.clinica_id IS DISTINCT FROM OLD.clinica_id
       OR NEW.comissao_gerada IS DISTINCT FROM OLD.comissao_gerada THEN
      RAISE EXCEPTION 'Perfil financeiro pode alterar apenas valor_cobrado e data_realizacao.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_procedimentos_realizados_update_rbac() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_procedimentos_realizados_update_rbac() FROM anon;

DROP TRIGGER IF EXISTS trg_enforce_procedimentos_realizados_update_rbac ON public.procedimentos_realizados;
CREATE TRIGGER trg_enforce_procedimentos_realizados_update_rbac
  BEFORE UPDATE ON public.procedimentos_realizados
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_procedimentos_realizados_update_rbac();

-- 5. RPC CLÍNICA AUTORIZADA PARA LEITURA COM paciente_id:
--    Apenas papéis clínicos/admin (super_admin, admin_clinica, admin, dentista)
--    podem consultar procedimentos_realizados com paciente_id, respeitando clínica e autoria.
CREATE OR REPLACE FUNCTION public.get_procedimentos_realizados_clinicos(p_clinica_id uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  clinica_id uuid,
  paciente_id uuid,
  dentista_id uuid,
  procedimento_id uuid,
  valor_cobrado numeric,
  comissao_gerada numeric,
  data_realizacao timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_role text;
  v_clinica_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado.';
  END IF;

  SELECT up.role::text
    INTO v_role
    FROM public.user_profiles up
   WHERE up.id = auth.uid();

  IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin_clinica', 'admin', 'dentista') THEN
    RAISE EXCEPTION 'Acesso negado: perfil sem permissão para dados clínicos de procedimentos.';
  END IF;

  IF v_role = 'super_admin' THEN
    SELECT ctx.clinica_id
      INTO v_clinica_id
      FROM public.super_admin_clinic_contexts ctx
      JOIN public.clinicas c ON c.id = ctx.clinica_id
     WHERE ctx.user_id = auth.uid()
     LIMIT 1;
  ELSE
    v_clinica_id := public.get_my_clinica_id();
  END IF;

  IF v_clinica_id IS NULL THEN
    RAISE EXCEPTION 'Contexto de clínica inválido ou não selecionado.';
  END IF;

  IF p_clinica_id IS NULL THEN
    RAISE EXCEPTION 'Parâmetro p_clinica_id obrigatório.';
  END IF;

  IF p_clinica_id <> v_clinica_id THEN
    RAISE EXCEPTION 'Acesso negado: p_clinica_id não corresponde ao contexto de clínica autorizado.';
  END IF;

  RETURN QUERY
  SELECT
    pr.id,
    pr.clinica_id,
    pr.paciente_id,
    pr.dentista_id,
    pr.procedimento_id,
    pr.valor_cobrado,
    pr.comissao_gerada,
    pr.data_realizacao,
    pr.created_at
  FROM public.procedimentos_realizados pr
  WHERE pr.clinica_id = v_clinica_id
    AND (
      v_role IN ('super_admin', 'admin_clinica', 'admin')
      OR (v_role = 'dentista' AND pr.dentista_id = auth.uid())
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_procedimentos_realizados_clinicos(uuid) TO authenticated;
