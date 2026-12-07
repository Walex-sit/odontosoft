-- =============================================================================
-- Migration incremental: correção do gatilho public.handle_new_user()
-- Etapa 2F — Preservar role existente em ON CONFLICT (id) DO UPDATE
--
-- Problema corrigido:
--   Anteriormente, ON CONFLICT (id) DO UPDATE sobrescrevia roles restritos
--   ('dentista', 'recepcao', 'financeiro') para 'admin_clinica' durante
--   sincronização de perfil.
--
-- Correção:
--   Preserva a inserção inicial com role = 'admin_clinica' para novos usuários,
--   e no conflito atualiza exclusivamente o campo email, mantendo role e
--   clinica_id intactos.
-- =============================================================================

CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    -- Insere o perfil com role 'admin_clinica' obrigatório para novos cadastros.
    -- O campo nome e email são extraídos dos metadados do Auth quando disponíveis.
    INSERT INTO public.user_profiles (id, nome, email, role)
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data->>'nome',
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            split_part(NEW.email, '@', 1)
        ),
        NEW.email,
        'admin_clinica'
    )
    ON CONFLICT (id) DO UPDATE
        SET
            email = EXCLUDED.email;

    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION "public"."handle_new_user"() IS 'Trigger AFTER INSERT em auth.users. Cria perfil em user_profiles com role=admin_clinica para novos usuários. Em caso de conflito de id, atualiza somente email sem alterar role ou clinica_id existentes.';
