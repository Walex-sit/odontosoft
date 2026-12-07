-- =============================================================================
-- Migration incremental: correção de segurança da view vw_conformidade_consentimentos
-- Nota: Esta migration é uma correção incremental para uma estrutura já existente
-- (a pasta supabase/migrations/ não contém o histórico completo do banco).
-- =============================================================================

-- 1. Ativar security_invoker para que a view execute com as permissões e RLS
--    do usuário invocador (em vez do owner postgres).
ALTER VIEW public.vw_conformidade_consentimentos SET (security_invoker = true);
-- 2. Revogar privilégios de PUBLIC e anon.
REVOKE ALL ON TABLE public.vw_conformidade_consentimentos FROM PUBLIC;
REVOKE ALL ON TABLE public.vw_conformidade_consentimentos FROM anon;
-- 3. Aplicar privilégio mínimo para authenticated (somente SELECT).
--    Privilégios de service_role e do proprietário são preservados sem alterações.
REVOKE ALL ON TABLE public.vw_conformidade_consentimentos FROM authenticated;
GRANT SELECT ON TABLE public.vw_conformidade_consentimentos TO authenticated;
