-- ==============================================================================
-- Migration: Tabela de registro e idempotência de lembretes de consultas
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.agendamento_lembretes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  agendamento_id uuid NOT NULL REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  canal text NOT NULL CHECK (canal IN ('email', 'whatsapp', 'sms')),
  data_consulta_alvo date NOT NULL,
  hora_consulta_alvo time NOT NULL,
  status text NOT NULL CHECK (status IN ('pendente', 'enviado', 'falhou', 'ignorado', 'indeterminado')),
  tentativas integer NOT NULL DEFAULT 0,
  resend_id text,
  erro_codigo text,
  erro_mensagem text,
  processado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_agendamento_lembrete_versao UNIQUE (
    agendamento_id,
    canal,
    data_consulta_alvo,
    hora_consulta_alvo
  )
);

CREATE INDEX IF NOT EXISTS idx_agendamento_lembretes_clinica_status
  ON public.agendamento_lembretes (clinica_id, status, data_consulta_alvo);

CREATE INDEX IF NOT EXISTS idx_agendamento_lembretes_agendamento
  ON public.agendamento_lembretes (agendamento_id);

ALTER TABLE public.agendamento_lembretes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agendamento_lembretes_select_clinica" ON public.agendamento_lembretes;
CREATE POLICY "agendamento_lembretes_select_clinica"
  ON public.agendamento_lembretes
  FOR SELECT
  TO authenticated
  USING (
    clinica_id = (SELECT clinica_id FROM public.user_profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "agendamento_lembretes_insert_clinica" ON public.agendamento_lembretes;
CREATE POLICY "agendamento_lembretes_insert_clinica"
  ON public.agendamento_lembretes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    clinica_id = (SELECT clinica_id FROM public.user_profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "agendamento_lembretes_update_clinica" ON public.agendamento_lembretes;
CREATE POLICY "agendamento_lembretes_update_clinica"
  ON public.agendamento_lembretes
  FOR UPDATE
  TO authenticated
  USING (
    clinica_id = (SELECT clinica_id FROM public.user_profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    clinica_id = (SELECT clinica_id FROM public.user_profiles WHERE id = auth.uid())
  );

-- Reserva atômica de processamento de lembrete (evita race condition entre crons simultâneos
-- e permite recuperação segura de registros 'pendente' abandonados após expiração).
CREATE OR REPLACE FUNCTION public.claim_agendamento_lembrete(
  p_clinica_id uuid,
  p_agendamento_id uuid,
  p_canal text,
  p_data_consulta_alvo date,
  p_hora_consulta_alvo time,
  p_max_attempts integer,
  p_stale_before timestamptz,
  p_idempotency_cutoff timestamptz,
  p_now timestamptz
)
RETURNS TABLE (claimed boolean, tentativas integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tentativas integer;
BEGIN
  -- Marca como 'indeterminado' qualquer registro 'pendente' que já ultrapassou a janela de idempotência,
  -- evitando reenvio automático após expiração da chave no provedor.
  UPDATE public.agendamento_lembretes
  SET
    status = 'indeterminado',
    erro_codigo = 'ENVIO_INDETERMINADO',
    erro_mensagem = 'Processamento anterior expirou fora da janela de idempotência; requer revisão.',
    updated_at = p_now
  WHERE
    agendamento_id = p_agendamento_id
    AND canal = p_canal
    AND data_consulta_alvo = p_data_consulta_alvo
    AND hora_consulta_alvo = p_hora_consulta_alvo
    AND status = 'pendente'
    AND COALESCE(processado_em, updated_at) <= p_idempotency_cutoff;

  INSERT INTO public.agendamento_lembretes (
    clinica_id,
    agendamento_id,
    canal,
    data_consulta_alvo,
    hora_consulta_alvo,
    status,
    tentativas,
    processado_em,
    updated_at
  )
  VALUES (
    p_clinica_id,
    p_agendamento_id,
    p_canal,
    p_data_consulta_alvo,
    p_hora_consulta_alvo,
    'pendente',
    1,
    p_now,
    p_now
  )
  ON CONFLICT (agendamento_id, canal, data_consulta_alvo, hora_consulta_alvo)
  DO UPDATE SET
    status = 'pendente',
    tentativas = public.agendamento_lembretes.tentativas + 1,
    erro_codigo = NULL,
    erro_mensagem = NULL,
    processado_em = p_now,
    updated_at = p_now
  WHERE
    public.agendamento_lembretes.tentativas < p_max_attempts
    AND (
      public.agendamento_lembretes.status = 'falhou'
      OR (
        public.agendamento_lembretes.status = 'pendente'
        AND COALESCE(public.agendamento_lembretes.processado_em, public.agendamento_lembretes.updated_at) <= p_stale_before
        AND COALESCE(public.agendamento_lembretes.processado_em, public.agendamento_lembretes.updated_at) > p_idempotency_cutoff
      )
    )
  RETURNING public.agendamento_lembretes.tentativas INTO v_tentativas;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_tentativas;
  ELSE
    RETURN QUERY SELECT false, 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_agendamento_lembrete(
  uuid, uuid, text, date, time, integer, timestamptz, timestamptz, timestamptz
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_agendamento_lembrete(
  uuid, uuid, text, date, time, integer, timestamptz, timestamptz, timestamptz
) TO service_role;
