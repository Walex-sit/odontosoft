-- =============================================================================
-- Teste de segurança local: public.vw_conformidade_consentimentos
-- Execução recomendada contra instância PostgreSQL / Supabase local (com
-- dados fictícios e ROLLBACK ao final).
-- Cobre cenários A, B, C, D, E e F da Etapa 2E.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_cid_a       UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_cid_b       UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    v_uid_a       UUID := '11111111-1111-1111-1111-111111111111';
    v_uid_b       UUID := '22222222-2222-2222-2222-222222222222';
    v_uid_super   UUID := '99999999-9999-9999-9999-999999999999';
    v_pac_a       UUID := 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1';
    v_pac_b       UUID := 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
    v_termo_a     UUID := 'a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3';
    v_termo_b     UUID := 'b3b3b3b3-b3b3-b3b3-b3b3-b3b3b3b3b3b3';
    v_cons_a      UUID := 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4';
    v_cons_b      UUID := 'b4b4b4b4-b4b4-b4b4-b4b4-b4b4b4b4b4b4';
    v_count       INTEGER;
    v_has_invoker BOOLEAN;
BEGIN
    -- F. Integridade estrutural: confirmar security_invoker = true na view
    SELECT COALESCE('security_invoker=true' = ANY(c.reloptions), false)
    INTO v_has_invoker
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'vw_conformidade_consentimentos';

    IF NOT v_has_invoker THEN
        RAISE EXCEPTION 'FALHA F: security_invoker=true não está ativo em vw_conformidade_consentimentos.';
    END IF;

    -- Setup fictício (como owner/service_role)
    INSERT INTO public.clinicas (id, nome) VALUES (v_cid_a, 'Clínica Fictícia A') ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.clinicas (id, nome) VALUES (v_cid_b, 'Clínica Fictícia B') ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email) VALUES (v_uid_a, 'user.a@ficticio.local') ON CONFLICT (id) DO NOTHING;
    INSERT INTO auth.users (id, email) VALUES (v_uid_b, 'user.b@ficticio.local') ON CONFLICT (id) DO NOTHING;
    INSERT INTO auth.users (id, email) VALUES (v_uid_super, 'super@ficticio.local') ON CONFLICT (id) DO NOTHING;

    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);

    INSERT INTO public.user_profiles (id, clinica_id, role, nome)
    VALUES (v_uid_a, v_cid_a, 'admin_clinica', 'Admin Fictício A')
    ON CONFLICT (id) DO UPDATE SET clinica_id = v_cid_a, role = 'admin_clinica';

    INSERT INTO public.user_profiles (id, clinica_id, role, nome)
    VALUES (v_uid_b, v_cid_b, 'admin_clinica', 'Admin Fictício B')
    ON CONFLICT (id) DO UPDATE SET clinica_id = v_cid_b, role = 'admin_clinica';

    INSERT INTO public.user_profiles (id, clinica_id, role, nome)
    VALUES (v_uid_super, NULL, 'super_admin', 'Super Admin Fictício')
    ON CONFLICT (id) DO UPDATE SET clinica_id = NULL, role = 'super_admin';

    INSERT INTO public.pacientes (id, clinica_id, nome)
    VALUES (v_pac_a, v_cid_a, 'Paciente Fictício A')
    ON CONFLICT (id) DO UPDATE SET clinica_id = v_cid_a;

    INSERT INTO public.pacientes (id, clinica_id, nome)
    VALUES (v_pac_b, v_cid_b, 'Paciente Fictício B')
    ON CONFLICT (id) DO UPDATE SET clinica_id = v_cid_b;

    INSERT INTO public.termos_privacidade (id, clinica_id, tipo, versao, texto_hash, ativo)
    VALUES (v_termo_a, v_cid_a, 'LGPD', '1.0', 'hash_a', true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.termos_privacidade (id, clinica_id, tipo, versao, texto_hash, ativo)
    VALUES (v_termo_b, v_cid_b, 'LGPD', '1.0', 'hash_b', true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.paciente_consentimentos (id, clinica_id, paciente_id, termo_id, status, meio)
    VALUES (v_cons_a, v_cid_a, v_pac_a, v_termo_a, 'ativo', 'eletronico_interno')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.paciente_consentimentos (id, clinica_id, paciente_id, termo_id, status, meio)
    VALUES (v_cons_b, v_cid_b, v_pac_b, v_termo_b, 'ativo', 'eletronico_interno')
    ON CONFLICT (id) DO NOTHING;

    -- A. Usuário anon não consegue consultar a view
    PERFORM set_config('role', 'anon', true);
    PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    BEGIN
        SELECT count(*) INTO v_count FROM public.vw_conformidade_consentimentos;
        RAISE EXCEPTION 'FALHA A: anon conseguiu consultar vw_conformidade_consentimentos (count=%)', v_count;
    EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- Esperado
    END;

    -- B. Usuário autenticado da Clínica A vê apenas Clínica A
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_uid_a), true);

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE paciente_id = v_pac_a;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA B: Usuário A deveria ver 1 registro da Clínica A, viu %', v_count;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE clinica_id <> v_cid_a OR paciente_id = v_pac_b;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA B: Usuário A visualizou % registros de outra clínica!', v_count;
    END IF;

    -- C. Usuário autenticado da Clínica B vê apenas Clínica B
    PERFORM set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_uid_b), true);

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE paciente_id = v_pac_b;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA C: Usuário B deveria ver 1 registro da Clínica B, viu %', v_count;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE clinica_id <> v_cid_b OR paciente_id = v_pac_a;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA C: Usuário B visualizou % registros de outra clínica!', v_count;
    END IF;

    -- D. Super Admin com contexto da Clínica A vê registros da Clínica A
    PERFORM set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_uid_super), true);
    PERFORM public.set_super_admin_context(v_cid_a);

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE paciente_id = v_pac_a;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALHA D: Super Admin com contexto A deveria ver 1 registro, viu %', v_count;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos
    WHERE clinica_id <> v_cid_a;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA D: Super Admin com contexto A vazou % registros de outra clínica!', v_count;
    END IF;

    -- E. Super Admin sem contexto recebe zero registros
    PERFORM public.clear_super_admin_context();

    SELECT count(*) INTO v_count
    FROM public.vw_conformidade_consentimentos;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALHA E: Super Admin sem contexto deveria ver 0 registros, viu %', v_count;
    END IF;

    PERFORM set_config('role', 'postgres', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

ROLLBACK;
