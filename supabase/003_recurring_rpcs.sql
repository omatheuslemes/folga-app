-- =============================================================================
-- FOLGA — 003: RPCs atômicas de Contas Fixas / Recorrências
-- Todas as funções usam SECURITY INVOKER (respeitam RLS do usuário autenticado).
-- =============================================================================

-- 1. Edita conta fixa/recorrência com escopo:
--    'this_month': altera apenas a linha do mês informado (is_override = true)
--    'this_and_future': se p_effective_month > start_month, faz split da regra
--      (fecha a antiga no mês anterior e cria nova a partir de p_effective_month),
--      movendo linhas já pagas >= p_effective_month sem alterar valores/datas
--      (evita duplicidade em ensure_month_entries) e atualizando linhas pendentes.
CREATE OR REPLACE FUNCTION public.update_recurring_rule_scope(
  p_rule_id uuid,
  p_effective_month date,
  p_scope text,
  p_title text,
  p_category_id uuid,
  p_amount_cents bigint,
  p_due_day smallint DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_rule public.recurring_rules%ROWTYPE;
  v_month date := date_trunc('month', p_effective_month)::date;
  v_prev_month date;
  v_new_rule_id uuid;
  v_last_day integer;
  v_occurred_on date;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  IF p_scope NOT IN ('this_month', 'this_and_future') THEN
    RAISE EXCEPTION 'Escopo inválido: %', p_scope;
  END IF;

  IF char_length(trim(COALESCE(p_title, ''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Título deve ter entre 1 e 80 caracteres';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Valor deve ser maior que zero';
  END IF;

  IF p_due_day IS NOT NULL AND p_due_day NOT BETWEEN 1 AND 31 THEN
    RAISE EXCEPTION 'Dia de vencimento deve estar entre 1 e 31';
  END IF;

  IF p_notes IS NOT NULL AND char_length(p_notes) > 300 THEN
    RAISE EXCEPTION 'Observações devem ter no máximo 300 caracteres';
  END IF;

  IF p_category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories c
    WHERE c.id = p_category_id AND c.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Categoria inválida';
  END IF;

  SELECT *
    INTO v_rule
  FROM public.recurring_rules r
  WHERE r.id = p_rule_id AND r.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta fixa não encontrada';
  END IF;

  v_last_day := EXTRACT(DAY FROM (v_month + interval '1 month' - interval '1 day'))::int;
  v_occurred_on := make_date(
    EXTRACT(YEAR FROM v_month)::int,
    EXTRACT(MONTH FROM v_month)::int,
    CASE WHEN p_due_day IS NULL THEN 1 ELSE LEAST(p_due_day::int, v_last_day) END
  );

  IF p_scope = 'this_month' THEN
    IF v_month < v_rule.start_month THEN
      RAISE EXCEPTION 'O mês selecionado é anterior ao início desta conta fixa';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.recurring_rule_id = v_rule.id
        AND t.competence_month = v_month
        AND t.user_id = v_user_id
    ) THEN
      UPDATE public.transactions t
      SET title = trim(p_title),
          category_id = p_category_id,
          amount_cents = p_amount_cents,
          notes = p_notes,
          occurred_on = CASE WHEN t.status = 'pending' THEN v_occurred_on ELSE t.occurred_on END,
          is_override = true
      WHERE t.recurring_rule_id = v_rule.id
        AND t.competence_month = v_month
        AND t.user_id = v_user_id;
    ELSE
      INSERT INTO public.transactions (
        user_id, kind, title, category_id, recurring_rule_id,
        amount_cents, competence_month, occurred_on, status, paid_on,
        is_override, notes
      ) VALUES (
        v_user_id, v_rule.kind, trim(p_title), p_category_id, v_rule.id,
        p_amount_cents, v_month, v_occurred_on, 'pending', NULL,
        true, p_notes
      );
    END IF;

    RETURN v_rule.id;
  END IF;

  -- Escopo: 'this_and_future'
  IF v_rule.end_month IS NOT NULL AND v_rule.end_month < v_month THEN
    RAISE EXCEPTION 'Esta conta fixa já foi encerrada antes de %', to_char(v_month, 'MM/YYYY');
  END IF;

  IF v_month <= v_rule.start_month THEN
    UPDATE public.recurring_rules
    SET title = trim(p_title),
        category_id = p_category_id,
        amount_cents = p_amount_cents,
        due_day = p_due_day,
        notes = p_notes
    WHERE id = v_rule.id AND user_id = v_user_id;

    UPDATE public.transactions t
    SET title = trim(p_title),
        category_id = p_category_id,
        amount_cents = p_amount_cents,
        notes = p_notes,
        occurred_on = make_date(
          EXTRACT(YEAR FROM t.competence_month)::int,
          EXTRACT(MONTH FROM t.competence_month)::int,
          CASE
            WHEN p_due_day IS NULL THEN 1
            ELSE LEAST(
              p_due_day::int,
              EXTRACT(DAY FROM (t.competence_month + interval '1 month' - interval '1 day'))::int
            )
          END
        ),
        is_override = false
    WHERE t.recurring_rule_id = v_rule.id
      AND t.user_id = v_user_id
      AND t.status = 'pending'
      AND t.competence_month >= v_month;

    RETURN v_rule.id;
  END IF;

  -- Split: preserva histórico anterior intacto e cria nova regra a partir de v_month
  v_prev_month := (v_month - interval '1 month')::date;

  UPDATE public.recurring_rules
  SET end_month = v_prev_month
  WHERE id = v_rule.id AND user_id = v_user_id;

  INSERT INTO public.recurring_rules (
    user_id, kind, title, category_id, amount_cents, due_day,
    start_month, end_month, is_active, notes
  ) VALUES (
    v_user_id, v_rule.kind, trim(p_title), p_category_id, p_amount_cents, p_due_day,
    v_month, v_rule.end_month, v_rule.is_active, p_notes
  )
  RETURNING id INTO v_new_rule_id;

  -- Move linhas já pagas >= v_month para a nova regra SEM alterar valor/data/título
  UPDATE public.transactions t
  SET recurring_rule_id = v_new_rule_id
  WHERE t.recurring_rule_id = v_rule.id
    AND t.user_id = v_user_id
    AND t.status = 'paid'
    AND t.competence_month >= v_month;

  -- Move e atualiza linhas pendentes >= v_month para a nova regra
  UPDATE public.transactions t
  SET recurring_rule_id = v_new_rule_id,
      title = trim(p_title),
      category_id = p_category_id,
      amount_cents = p_amount_cents,
      notes = p_notes,
      occurred_on = make_date(
        EXTRACT(YEAR FROM t.competence_month)::int,
        EXTRACT(MONTH FROM t.competence_month)::int,
        CASE
          WHEN p_due_day IS NULL THEN 1
          ELSE LEAST(
            p_due_day::int,
            EXTRACT(DAY FROM (t.competence_month + interval '1 month' - interval '1 day'))::int
          )
        END
      ),
      is_override = false
  WHERE t.recurring_rule_id = v_rule.id
    AND t.user_id = v_user_id
    AND t.status = 'pending'
    AND t.competence_month >= v_month;

  RETURN v_new_rule_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_recurring_rule_scope(uuid, date, text, text, uuid, bigint, smallint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_recurring_rule_scope(uuid, date, text, text, uuid, bigint, smallint, text) TO authenticated;

-- 2. Encerra ou pausa conta fixa a partir de um mês, mantendo histórico pago
CREATE OR REPLACE FUNCTION public.stop_recurring_rule(
  p_rule_id uuid,
  p_effective_month date,
  p_delete_future_pending boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_rule public.recurring_rules%ROWTYPE;
  v_month date := date_trunc('month', p_effective_month)::date;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  SELECT *
    INTO v_rule
  FROM public.recurring_rules r
  WHERE r.id = p_rule_id AND r.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta fixa não encontrada';
  END IF;

  IF v_month <= v_rule.start_month THEN
    UPDATE public.recurring_rules
    SET is_active = false
    WHERE id = v_rule.id AND user_id = v_user_id;
  ELSE
    UPDATE public.recurring_rules
    SET end_month = (v_month - interval '1 month')::date
    WHERE id = v_rule.id AND user_id = v_user_id;
  END IF;

  IF p_delete_future_pending THEN
    DELETE FROM public.transactions t
    WHERE t.recurring_rule_id = v_rule.id
      AND t.user_id = v_user_id
      AND t.status = 'pending'
      AND t.competence_month >= v_month;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.stop_recurring_rule(uuid, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stop_recurring_rule(uuid, date, boolean) TO authenticated;
