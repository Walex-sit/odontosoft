-- =============================================================================
-- Migration local (Etapa 2/2): Endurecimento RLS por papel (RBAC no PostgreSQL)
-- Tabelas: public.pacientes e public.agendamentos
-- Data: 2026-12-07
-- Status: NÃO APLICADA AO BANCO REMOTO (aplicar SOMENTE APÓS a migration
--         20261207000001_rpc_resumo_financeiro_pacientes_agendamentos.sql e
--         após o deploy da aplicação que consome as novas RPCs)
--
-- Objetivo:
--   Garantir defesa em profundidade no PostgreSQL (PostgREST / chamadas diretas)
--   alinhando as políticas RLS de pacientes e agendamentos à matriz de
--   permissões da aplicação, sem remover nem enfraquecer as políticas
--   existentes de isolamento por clinica_id.
--
-- Estratégia:
--   Uso de políticas AS RESTRICTIVE, que atuam em conjunto (AND) com as
--   políticas PERMISSIVE já existentes de isolamento multi-tenant.
--
-- Rollback documentado:
--   DROP POLICY IF EXISTS "rbac_restrictive_pacientes_select" ON public.pacientes;
--   DROP POLICY IF EXISTS "rbac_restrictive_pacientes_insert" ON public.pacientes;
--   DROP POLICY IF EXISTS "rbac_restrictive_pacientes_update" ON public.pacientes;
--   DROP POLICY IF EXISTS "rbac_restrictive_pacientes_delete" ON public.pacientes;
--   DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_select" ON public.agendamentos;
--   DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_insert" ON public.agendamentos;
--   DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_update" ON public.agendamentos;
--   DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_delete" ON public.agendamentos;
-- =============================================================================

-- 1. PACIENTES:
--    SELECT, INSERT, UPDATE: super_admin, admin_clinica, admin, dentista, recepcao
--    DELETE: apenas super_admin, admin_clinica, admin
--    Bloqueia financeiro de acessar dados pessoais/clínicos via PostgREST.
--    Bloqueia dentista e recepcao de excluir pacientes via PostgREST.

DROP POLICY IF EXISTS "rbac_restrictive_pacientes_select" ON public.pacientes;
CREATE POLICY "rbac_restrictive_pacientes_select"
  ON public.pacientes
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = pacientes.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_pacientes_insert" ON public.pacientes;
CREATE POLICY "rbac_restrictive_pacientes_insert"
  ON public.pacientes
  AS RESTRICTIVE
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = pacientes.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_pacientes_update" ON public.pacientes;
CREATE POLICY "rbac_restrictive_pacientes_update"
  ON public.pacientes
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = pacientes.clinica_id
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = pacientes.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_pacientes_delete" ON public.pacientes;
CREATE POLICY "rbac_restrictive_pacientes_delete"
  ON public.pacientes
  AS RESTRICTIVE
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
            AND up.clinica_id = pacientes.clinica_id
          )
        )
    )
  );

-- 2. AGENDAMENTOS:
--    SELECT, INSERT, UPDATE, DELETE: super_admin, admin_clinica, admin, dentista, recepcao
--    Bloqueia financeiro de acessar agendamentos completos via PostgREST.

DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_select" ON public.agendamentos;
CREATE POLICY "rbac_restrictive_agendamentos_select"
  ON public.agendamentos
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = agendamentos.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_insert" ON public.agendamentos;
CREATE POLICY "rbac_restrictive_agendamentos_insert"
  ON public.agendamentos
  AS RESTRICTIVE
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = agendamentos.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_update" ON public.agendamentos;
CREATE POLICY "rbac_restrictive_agendamentos_update"
  ON public.agendamentos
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = agendamentos.clinica_id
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = agendamentos.clinica_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "rbac_restrictive_agendamentos_delete" ON public.agendamentos;
CREATE POLICY "rbac_restrictive_agendamentos_delete"
  ON public.agendamentos
  AS RESTRICTIVE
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
            up.role::text IN ('admin_clinica', 'admin', 'dentista', 'recepcao')
            AND up.clinica_id = agendamentos.clinica_id
          )
        )
    )
  );
