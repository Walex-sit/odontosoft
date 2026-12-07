-- =============================================================================
-- Migration local: Proteção transacional contra dupla reserva em agendamentos
-- Data: 2026-12-07
-- Status: NÃO APLICADA AO BANCO REMOTO
--
-- Objetivo:
--   Impedir que duas requisições simultâneas reservem horários sobrepostos
--   para o mesmo dentista na mesma clínica, usando EXCLUDE USING gist.
--
-- Impacto:
--   - Cria extensão btree_gist (se não existir).
--   - Cria função IMMUTABLE public.agendamento_interval(date, time, time).
--   - Adiciona constraint agendamentos_no_overlap_gist em public.agendamentos.
--   - Intervalos semiabertos '[)' permitem horários adjacentes (ex: 09:00-09:30 e 09:30-10:00).
--   - Registros com status = 'cancelado' ou dentista_id IS NULL são ignorados.
--   - Quando hora_fim IS NULL, assume duração padrão de 30 minutos.
--
-- Rollback:
--   ALTER TABLE public.agendamentos DROP CONSTRAINT IF EXISTS agendamentos_no_overlap_gist;
--   DROP FUNCTION IF EXISTS public.agendamento_interval(date, time, time);
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE OR REPLACE FUNCTION public.agendamento_interval(
  p_data date,
  p_hora_inicio time,
  p_hora_fim time
) RETURNS tsrange
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_inicio timestamp;
  v_fim timestamp;
BEGIN
  v_inicio := p_data + p_hora_inicio;

  IF p_hora_fim IS NOT NULL AND p_hora_fim > p_hora_inicio THEN
    v_fim := p_data + p_hora_fim;
  ELSE
    v_fim := v_inicio + interval '30 minutes';
  END IF;

  RETURN tsrange(v_inicio, v_fim, '[)');
END;
$$;

-- Verificação preventiva: não apagar dados existentes; abortar com mensagem clara se houver conflitos legados.
DO $$
DECLARE
  v_conflitos integer;
BEGIN
  SELECT COUNT(*) INTO v_conflitos
  FROM public.agendamentos a
  JOIN public.agendamentos b
    ON a.id < b.id
   AND a.clinica_id = b.clinica_id
   AND a.dentista_id = b.dentista_id
   AND a.status <> 'cancelado'
   AND b.status <> 'cancelado'
   AND a.dentista_id IS NOT NULL
   AND public.agendamento_interval(a.data_consulta, a.hora_consulta, a.hora_fim)
    && public.agendamento_interval(b.data_consulta, b.hora_consulta, b.hora_fim);

  IF v_conflitos > 0 THEN
    RAISE EXCEPTION 'Existem % pares de agendamentos ativos conflitantes. Resolva-os antes de aplicar agendamentos_no_overlap_gist.', v_conflitos;
  END IF;
END;
$$;

ALTER TABLE public.agendamentos
  DROP CONSTRAINT IF EXISTS agendamentos_no_overlap_gist;

ALTER TABLE public.agendamentos
  ADD CONSTRAINT agendamentos_no_overlap_gist
  EXCLUDE USING gist (
    clinica_id WITH =,
    dentista_id WITH =,
    public.agendamento_interval(data_consulta, hora_consulta, hora_fim) WITH &&
  )
  WHERE (status <> 'cancelado' AND dentista_id IS NOT NULL);
