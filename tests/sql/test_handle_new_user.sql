-- =============================================================================
-- Teste de regressão em PostgreSQL para public.handle_new_user() (Etapa 2F)
--
-- Executa dentro de uma transação com ROLLBACK ao final para não persistir
-- dados de teste. Requer ambiente PostgreSQL com schema auth.users,
-- public.user_profiles e a migration 20261206000001 aplicada.
--
-- Cenários cobertos:
--   A. Perfil existente com role 'dentista' permanece 'dentista' após conflito.
--   B. Perfil existente com role 'recepcao' permanece 'recepcao' após conflito.
--   C. Perfil existente com role 'financeiro' permanece 'financeiro' após conflito.
--   D. Perfil existente com role 'super_admin' permanece 'super_admin' após conflito.
--   E. Perfil existente com role 'admin_clinica' permanece 'admin_clinica' após conflito.
--   F. Perfil novo continua sendo criado inicialmente com 'admin_clinica'.
--   G. Perfil existente tem o e-mail atualizado sem alterar role ou clinica_id.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_clinica_id uuid := gen_random_uuid();
    v_id_dentista uuid := gen_random_uuid();
    v_id_recepcao uuid := gen_random_uuid();
    v_id_financeiro uuid := gen_random_uuid();
    v_id_super_admin uuid := gen_random_uuid();
    v_id_admin_clinica uuid := gen_random_uuid();
    v_id_novo uuid := gen_random_uuid();
    v_role text;
    v_email text;
    v_clinica uuid;
BEGIN
    -- Preparar perfis pré-existentes (cenários A, B, C, D, E, G)
    INSERT INTO public.user_profiles (id, nome, email, role, clinica_id)
    VALUES
        (v_id_dentista,      'Dentista Teste',      'dentista.antigo@teste.local',      'dentista',      v_clinica_id),
        (v_id_recepcao,      'Recepcao Teste',      'recepcao.antigo@teste.local',      'recepcao',      v_clinica_id),
        (v_id_financeiro,    'Financeiro Teste',    'financeiro.antigo@teste.local',    'financeiro',    v_clinica_id),
        (v_id_super_admin,   'Super Admin Teste',   'superadmin.antigo@teste.local',    'super_admin',   NULL),
        (v_id_admin_clinica, 'Admin Clinica Teste', 'adminclinica.antigo@teste.local',  'admin_clinica', v_clinica_id);

    -- Simular disparo do trigger handle_new_user() via INSERT em auth.users
    -- para os usuários já existentes (conflito de id) e para um usuário novo (F)
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES
        (v_id_dentista,      'dentista.novo@teste.local',      '{"nome": "Dentista Teste"}'::jsonb),
        (v_id_recepcao,      'recepcao.novo@teste.local',      '{"nome": "Recepcao Teste"}'::jsonb),
        (v_id_financeiro,    'financeiro.novo@teste.local',    '{"nome": "Financeiro Teste"}'::jsonb),
        (v_id_super_admin,   'superadmin.novo@teste.local',    '{"nome": "Super Admin Teste"}'::jsonb),
        (v_id_admin_clinica, 'adminclinica.novo@teste.local',  '{"nome": "Admin Clinica Teste"}'::jsonb),
        (v_id_novo,          'novo.admin@teste.local',         '{"nome": "Novo Admin"}'::jsonb);

    -- A. dentista permanece dentista
    SELECT role::text, email, clinica_id INTO v_role, v_email, v_clinica
    FROM public.user_profiles WHERE id = v_id_dentista;
    IF v_role <> 'dentista' THEN
        RAISE EXCEPTION 'Cenário A falhou: esperado dentista, obtido %', v_role;
    END IF;
    -- G. email atualizado e clinica_id preservado
    IF v_email <> 'dentista.novo@teste.local' OR v_clinica IS DISTINCT FROM v_clinica_id THEN
        RAISE EXCEPTION 'Cenário G falhou para dentista: email=%, clinica_id=%', v_email, v_clinica;
    END IF;

    -- B. recepcao permanece recepcao
    SELECT role::text INTO v_role FROM public.user_profiles WHERE id = v_id_recepcao;
    IF v_role <> 'recepcao' THEN
        RAISE EXCEPTION 'Cenário B falhou: esperado recepcao, obtido %', v_role;
    END IF;

    -- C. financeiro permanece financeiro
    SELECT role::text INTO v_role FROM public.user_profiles WHERE id = v_id_financeiro;
    IF v_role <> 'financeiro' THEN
        RAISE EXCEPTION 'Cenário C falhou: esperado financeiro, obtido %', v_role;
    END IF;

    -- D. super_admin permanece super_admin
    SELECT role::text INTO v_role FROM public.user_profiles WHERE id = v_id_super_admin;
    IF v_role <> 'super_admin' THEN
        RAISE EXCEPTION 'Cenário D falhou: esperado super_admin, obtido %', v_role;
    END IF;

    -- E. admin_clinica permanece admin_clinica
    SELECT role::text INTO v_role FROM public.user_profiles WHERE id = v_id_admin_clinica;
    IF v_role <> 'admin_clinica' THEN
        RAISE EXCEPTION 'Cenário E falhou: esperado admin_clinica, obtido %', v_role;
    END IF;

    -- F. perfil novo é criado inicialmente com admin_clinica
    SELECT role::text INTO v_role FROM public.user_profiles WHERE id = v_id_novo;
    IF v_role <> 'admin_clinica' THEN
        RAISE EXCEPTION 'Cenário F falhou: esperado admin_clinica, obtido %', v_role;
    END IF;
END $$;

ROLLBACK;
