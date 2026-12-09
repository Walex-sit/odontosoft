-- ==============================================================================
-- Migration: 20261207000005_prontuarios_anexos_storage.sql
-- Descrição: Infraestrutura de Anexos Clínicos do Prontuário (Radiografias,
--            Fotografias Odontológicas, Exames em PDF e Documentos Clínicos).
-- Status: NÃO APLICADA AO BANCO REMOTO (migration local).
--
-- Segurança:
--   - Bucket PRIVADO (public = false): exige Signed URLs temporárias.
--   - Isolamento Multi-Tenant estrito por clinica_id no Storage e na tabela.
--   - RBAC restrito aos papéis clínicos/admin (super_admin, admin_clinica, admin, dentista).
--   - Bloqueio explícito de recepcao e financeiro.
-- ==============================================================================

-- ── 1. Bucket Privado para Anexos Clínicos ────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'prontuarios-anexos',
    'prontuarios-anexos',
    false, -- Estritamente PRIVADO
    10485760, -- 10 MB por arquivo
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = 10485760,
        allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

-- ── 2. Políticas RLS de Storage (storage.objects) ─────────────────────────────
DROP POLICY IF EXISTS "prontuarios-anexos: select restrito ao tenant e papel" ON storage.objects;
DROP POLICY IF EXISTS "prontuarios-anexos: insert restrito ao tenant e papel" ON storage.objects;
DROP POLICY IF EXISTS "prontuarios-anexos: delete restrito ao tenant e papel" ON storage.objects;

CREATE POLICY "prontuarios-anexos: select restrito ao tenant e papel"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'prontuarios-anexos'
    AND (storage.foldername(name))[1] = (
        SELECT up.clinica_id::text
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
        LIMIT 1
    )
);

CREATE POLICY "prontuarios-anexos: insert restrito ao tenant e papel"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'prontuarios-anexos'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = (
        SELECT up.clinica_id::text
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
        LIMIT 1
    )
);

CREATE POLICY "prontuarios-anexos: delete restrito ao tenant e papel"
ON storage.objects FOR DELETE
TO authenticated
USING (
    bucket_id = 'prontuarios-anexos'
    AND (storage.foldername(name))[1] = (
        SELECT up.clinica_id::text
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
        LIMIT 1
    )
);

-- ── 3. Tabela de Metadados de Anexos Clínicos ─────────────────────────────────
CREATE TABLE IF NOT EXISTS public.prontuarios_anexos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
    paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
    prontuario_id uuid NOT NULL REFERENCES public.prontuarios(id) ON DELETE CASCADE,
    nome_original text NOT NULL,
    storage_path text NOT NULL UNIQUE,
    categoria text NOT NULL CHECK (categoria IN ('radiografia', 'fotografia', 'exame_pdf', 'documento_clinico')),
    mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
    tamanho_bytes bigint NOT NULL CHECK (tamanho_bytes > 0 AND tamanho_bytes <= 10485760),
    descricao text,
    uploaded_by uuid NOT NULL REFERENCES auth.users(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prontuarios_anexos_clinica_prontuario
    ON public.prontuarios_anexos (clinica_id, prontuario_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prontuarios_anexos_clinica_paciente
    ON public.prontuarios_anexos (clinica_id, paciente_id, created_at DESC);

ALTER TABLE public.prontuarios_anexos ENABLE ROW LEVEL SECURITY;

-- ── 4. Políticas RLS da Tabela public.prontuarios_anexos ──────────────────────
DROP POLICY IF EXISTS "prontuarios_anexos_select_clinica_rbac" ON public.prontuarios_anexos;
CREATE POLICY "prontuarios_anexos_select_clinica_rbac"
ON public.prontuarios_anexos FOR SELECT
TO authenticated
USING (
    clinica_id = public.get_my_clinica_id()
    AND EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
    )
);

DROP POLICY IF EXISTS "prontuarios_anexos_insert_clinica_rbac" ON public.prontuarios_anexos;
CREATE POLICY "prontuarios_anexos_insert_clinica_rbac"
ON public.prontuarios_anexos FOR INSERT
TO authenticated
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND uploaded_by = auth.uid()
    AND EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND up.role::text IN ('super_admin', 'admin_clinica', 'admin', 'dentista')
    )
);

DROP POLICY IF EXISTS "prontuarios_anexos_delete_clinica_rbac" ON public.prontuarios_anexos;
CREATE POLICY "prontuarios_anexos_delete_clinica_rbac"
ON public.prontuarios_anexos FOR DELETE
TO authenticated
USING (
    clinica_id = public.get_my_clinica_id()
    AND EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = auth.uid()
          AND (
              up.role::text IN ('super_admin', 'admin_clinica', 'admin')
              OR (up.role::text = 'dentista' AND prontuarios_anexos.uploaded_by = auth.uid())
          )
    )
);
