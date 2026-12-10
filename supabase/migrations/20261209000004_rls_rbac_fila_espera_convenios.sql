-- Migration corretiva: Endurece RLS e RBAC em agenda_fila_espera e convenios
-- utilizando public.get_my_clinica_id() (inclui contexto de super_admin) e
-- public.get_my_role(), sem conceder permissões desnecessárias de DELETE.

-- =============================================================================
-- 1. AGENDA_FILA_ESPERA
-- =============================================================================
DROP POLICY IF EXISTS "agenda_fila_espera_select_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_select_clinica"
  ON public.agenda_fila_espera
  FOR SELECT
  TO authenticated
  USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );

DROP POLICY IF EXISTS "agenda_fila_espera_insert_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_insert_clinica"
  ON public.agenda_fila_espera
  FOR INSERT
  TO authenticated
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );

DROP POLICY IF EXISTS "agenda_fila_espera_update_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_update_clinica"
  ON public.agenda_fila_espera
  FOR UPDATE
  TO authenticated
  USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  )
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );

DROP POLICY IF EXISTS "agenda_fila_espera_delete_clinica" ON public.agenda_fila_espera;
CREATE POLICY "agenda_fila_espera_delete_clinica"
  ON public.agenda_fila_espera
  FOR DELETE
  TO authenticated
  USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'recepcao')
  );

-- =============================================================================
-- 2. CONVENIOS (sem DELETE direto; inativação via UPDATE ativo = false)
-- =============================================================================
DROP POLICY IF EXISTS "convenios_select_clinica" ON public.convenios;
CREATE POLICY "convenios_select_clinica"
  ON public.convenios
  FOR SELECT
  TO authenticated
  USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );

DROP POLICY IF EXISTS "convenios_insert_clinica" ON public.convenios;
CREATE POLICY "convenios_insert_clinica"
  ON public.convenios
  FOR INSERT
  TO authenticated
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );

DROP POLICY IF EXISTS "convenios_update_clinica" ON public.convenios;
CREATE POLICY "convenios_update_clinica"
  ON public.convenios
  FOR UPDATE
  TO authenticated
  USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  )
  WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('super_admin', 'admin_clinica', 'admin', 'dentista', 'recepcao')
  );
