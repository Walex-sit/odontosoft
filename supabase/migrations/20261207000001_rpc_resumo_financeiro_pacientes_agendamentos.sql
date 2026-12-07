-- =============================================================================
-- Migration local (Etapa 1/2): RPCs SECURITY DEFINER de resumo financeiro
-- Tabelas consultadas: public.pacientes e public.agendamentos
-- Data: 2026-12-07
-- Status: NÃO APLICADA AO BANCO REMOTO (aplicar ANTES do deploy da aplicação e
--         ANTES da migration 20261207000007_rls_rbac_hardening_pacientes_agendamentos.sql)
--
-- Objetivo:
--   Criar as RPCs SECURITY DEFINER com search_path fixo, validação de auth.uid(),
--   papel e clínica ativa para dados mínimos necessários ao Dashboard / Performance.
--   Não ativa novas políticas RLS nesta etapa, garantindo compatibilidade com a
--   produção antiga durante a janela de atualização.
--
-- Rollback documentado:
--   DROP FUNCTION IF EXISTS public.get_pacientes_resumo_financeiro(uuid);
--   DROP FUNCTION IF EXISTS public.get_agendamentos_resumo_financeiro(uuid, date);
-- =============================================================================

-- RPCs SECURITY DEFINER para dados mínimos necessários ao Dashboard / Performance
-- Permite que financeiro (e papéis autorizados) obtenham apenas id, nome e
-- created_at de pacientes ou status/horário de agendamentos do dia, sem expor
-- CPF, telefone, email, endereço, observações clínicas ou dados sensíveis.

CREATE OR REPLACE FUNCTION public.get_pacientes_resumo_financeiro(
  p_clinica_id uuid
)
RETURNS TABLE (
  id uuid,
  nome text,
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

  IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin_clinica', 'admin', 'financeiro', 'dentista', 'recepcao') THEN
    RAISE EXCEPTION 'Acesso negado: perfil sem permissão para resumo de pacientes.';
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

  IF p_clinica_id IS NULL OR p_clinica_id <> v_clinica_id THEN
    RAISE EXCEPTION 'Acesso negado: p_clinica_id não corresponde ao contexto de clínica autorizado.';
  END IF;

  RETURN QUERY
  SELECT p.id, p.nome, p.created_at
  FROM public.pacientes p
  WHERE p.clinica_id = v_clinica_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_pacientes_resumo_financeiro(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_agendamentos_resumo_financeiro(
  p_clinica_id uuid,
  p_data_consulta date
)
RETURNS TABLE (
  id uuid,
  hora_consulta time,
  procedimento text,
  status text,
  paciente_id uuid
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

  IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin_clinica', 'admin', 'financeiro', 'dentista', 'recepcao') THEN
    RAISE EXCEPTION 'Acesso negado: perfil sem permissão para resumo de agendamentos.';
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

  IF p_clinica_id IS NULL OR p_clinica_id <> v_clinica_id THEN
    RAISE EXCEPTION 'Acesso negado: p_clinica_id não corresponde ao contexto de clínica autorizado.';
  END IF;

  RETURN QUERY
  SELECT
    a.id,
    a.hora_consulta,
    CASE WHEN v_role = 'financeiro' THEN NULL::text ELSE a.procedimento END AS procedimento,
    a.status,
    CASE WHEN v_role = 'financeiro' THEN NULL::uuid ELSE a.paciente_id END AS paciente_id
  FROM public.agendamentos a
  WHERE a.clinica_id = v_clinica_id
    AND a.data_consulta = p_data_consulta;
END;
$$;

REVOKE ALL ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_agendamentos_resumo_financeiro(uuid, date) TO authenticated;
