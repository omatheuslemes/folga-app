-- =============================================================================
-- FOLGA — 002: RPCs atômicas de Saldo, Financiamentos e Edição de Compras
-- Todas as funções usam SECURITY INVOKER (respeitam RLS do usuário autenticado).
-- =============================================================================

-- 1. Saldo acumulado real no servidor (elimina risco do limite de 1.000 linhas)
CREATE OR REPLACE FUNCTION public.get_cash_balance()
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_opening bigint := 0;
  v_start_date date := current_date;
  v_income_paid bigint := 0;
  v_expense_paid bigint := 0;
  v_cards_paid bigint := 0;
  v_loans_paid bigint := 0;
  v_loans_extra bigint := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  SELECT s.opening_balance_cents, s.balance_start_date
    INTO v_opening, v_start_date
  FROM public.user_settings s
  WHERE s.user_id = v_user_id;

  IF NOT FOUND THEN
    v_opening := 0;
    v_start_date := current_date;
  END IF;

  SELECT
    COALESCE(SUM(t.amount_cents) FILTER (WHERE t.kind = 'income'), 0)::bigint,
    COALESCE(SUM(t.amount_cents) FILTER (WHERE t.kind = 'expense'), 0)::bigint
    INTO v_income_paid, v_expense_paid
  FROM public.transactions t
  WHERE t.user_id = v_user_id
    AND t.status = 'paid'
    AND t.paid_on >= v_start_date;

  SELECT COALESCE(SUM(c.paid_amount_cents), 0)::bigint
    INTO v_cards_paid
  FROM public.card_bill_payments c
  WHERE c.user_id = v_user_id
    AND c.status = 'paid'
    AND c.paid_on >= v_start_date;

  SELECT COALESCE(SUM(li.paid_amount_cents), 0)::bigint
    INTO v_loans_paid
  FROM public.loan_installments li
  WHERE li.user_id = v_user_id
    AND li.status = 'paid'
    AND li.origin = 'app'
    AND li.paid_on >= v_start_date;

  SELECT COALESCE(SUM(le.amount_cents), 0)::bigint
    INTO v_loans_extra
  FROM public.loan_extra_payments le
  WHERE le.user_id = v_user_id
    AND le.payment_date >= v_start_date;

  RETURN v_opening + v_income_paid - v_expense_paid - v_cards_paid - v_loans_paid - v_loans_extra;
END;
$$;

REVOKE ALL ON FUNCTION public.get_cash_balance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cash_balance() TO authenticated;

-- 2. Cria financiamento + parcelas (pré-existentes não afetam Saldo Atual)
CREATE OR REPLACE FUNCTION public.create_loan(
  p_name text,
  p_installment_amount_cents bigint,
  p_total_installments integer,
  p_initial_paid_installments integer,
  p_first_pending_month date,
  p_due_day smallint DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_loan_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_loan_id uuid := COALESCE(p_loan_id, gen_random_uuid());
  v_first_pending date := date_trunc('month', p_first_pending_month)::date;
  v_start_month date;
  v_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  IF char_length(trim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Nome do financiamento deve ter entre 1 e 80 caracteres';
  END IF;

  IF p_installment_amount_cents IS NULL OR p_installment_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Valor da parcela deve ser maior que zero';
  END IF;

  IF p_total_installments IS NULL OR p_total_installments NOT BETWEEN 1 AND 480 THEN
    RAISE EXCEPTION 'Total de parcelas deve estar entre 1 e 480';
  END IF;

  IF p_initial_paid_installments IS NULL
     OR p_initial_paid_installments < 0
     OR p_initial_paid_installments > p_total_installments THEN
    RAISE EXCEPTION 'Parcelas já pagas deve estar entre 0 e o total de parcelas';
  END IF;

  IF p_due_day IS NOT NULL AND p_due_day NOT BETWEEN 1 AND 31 THEN
    RAISE EXCEPTION 'Dia de vencimento deve estar entre 1 e 31';
  END IF;

  -- Idempotência por UUID gerado no client
  IF EXISTS (
    SELECT 1 FROM public.loans l
    WHERE l.id = v_loan_id AND l.user_id = v_user_id
  ) THEN
    RETURN v_loan_id;
  END IF;

  v_start_month := (v_first_pending - make_interval(months => p_initial_paid_installments))::date;
  v_status := CASE
    WHEN p_initial_paid_installments = p_total_installments THEN 'settled'
    ELSE 'active'
  END;

  INSERT INTO public.loans (
    id, user_id, name, category_id, installment_amount_cents,
    total_installments, initial_paid_installments, start_month,
    due_day, status, notes
  ) VALUES (
    v_loan_id, v_user_id, trim(p_name), p_category_id, p_installment_amount_cents,
    p_total_installments, p_initial_paid_installments, v_start_month,
    p_due_day, v_status, p_notes
  );

  INSERT INTO public.loan_installments (
    user_id, loan_id, installment_number, due_month,
    amount_cents, status, origin, paid_on, paid_amount_cents
  )
  SELECT
    v_user_id,
    v_loan_id,
    gs.n,
    (v_start_month + make_interval(months => gs.n - 1))::date,
    p_installment_amount_cents,
    CASE WHEN gs.n <= p_initial_paid_installments THEN 'paid' ELSE 'pending' END,
    CASE WHEN gs.n <= p_initial_paid_installments THEN 'preexisting' ELSE 'app' END,
    NULL,
    NULL
  FROM generate_series(1, p_total_installments) AS gs(n);

  RETURN v_loan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_loan(text, bigint, integer, integer, date, smallint, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_loan(text, bigint, integer, integer, date, smallint, uuid, text, uuid) TO authenticated;

-- 3. Dá baixa ou reabre uma parcela de financiamento e sincroniza loans.status
CREATE OR REPLACE FUNCTION public.toggle_loan_installment(
  p_installment_id uuid,
  p_mark_paid boolean,
  p_paid_on date DEFAULT current_date,
  p_paid_amount_cents bigint DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_row public.loan_installments%ROWTYPE;
  v_amount bigint;
  v_new_loan_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  SELECT *
    INTO v_row
  FROM public.loan_installments li
  WHERE li.id = p_installment_id AND li.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela não encontrada';
  END IF;

  IF v_row.origin = 'preexisting' THEN
    RAISE EXCEPTION 'Parcelas anteriores ao uso do app não podem ser alteradas';
  END IF;

  IF v_row.status = 'amortized' THEN
    RAISE EXCEPTION 'Parcelas amortizadas não podem ser reabertas por aqui';
  END IF;

  IF p_mark_paid THEN
    v_amount := COALESCE(p_paid_amount_cents, v_row.amount_cents);
    IF v_amount < 0 THEN
      RAISE EXCEPTION 'Valor pago inválido';
    END IF;

    UPDATE public.loan_installments
    SET status = 'paid',
        paid_on = COALESCE(p_paid_on, current_date),
        paid_amount_cents = v_amount
    WHERE id = v_row.id AND user_id = v_user_id;
  ELSE
    UPDATE public.loan_installments
    SET status = 'pending',
        paid_on = NULL,
        paid_amount_cents = NULL
    WHERE id = v_row.id AND user_id = v_user_id;
  END IF;

  SELECT CASE
    WHEN l.status = 'archived' THEN 'archived'
    WHEN EXISTS (
      SELECT 1 FROM public.loan_installments li
      WHERE li.loan_id = v_row.loan_id
        AND li.user_id = v_user_id
        AND li.status = 'pending'
    ) THEN 'active'
    ELSE 'settled'
  END
    INTO v_new_loan_status
  FROM public.loans l
  WHERE l.id = v_row.loan_id AND l.user_id = v_user_id;

  UPDATE public.loans
  SET status = v_new_loan_status
  WHERE id = v_row.loan_id AND user_id = v_user_id;

  RETURN v_new_loan_status;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_loan_installment(uuid, boolean, date, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_loan_installment(uuid, boolean, date, bigint) TO authenticated;

-- 4. Registra amortização extra (reduce_term ou reduce_amount)
CREATE OR REPLACE FUNCTION public.apply_loan_amortization(
  p_loan_id uuid,
  p_amount_cents bigint,
  p_strategy text,
  p_installments_to_settle integer DEFAULT 0,
  p_new_installment_cents bigint DEFAULT NULL,
  p_payment_date date DEFAULT current_date,
  p_notes text DEFAULT NULL,
  p_payment_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_payment_id uuid := COALESCE(p_payment_id, gen_random_uuid());
  v_payment_date date := COALESCE(p_payment_date, current_date);
  v_pending_count integer := 0;
  v_reduced integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  IF p_payment_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.loan_extra_payments le
    WHERE le.id = p_payment_id AND le.user_id = v_user_id
  ) THEN
    RETURN p_payment_id;
  END IF;

  PERFORM 1
  FROM public.loans l
  WHERE l.id = p_loan_id AND l.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Financiamento não encontrado';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Valor da amortização deve ser maior que zero';
  END IF;

  IF p_strategy NOT IN ('reduce_term', 'reduce_amount') THEN
    RAISE EXCEPTION 'Estratégia inválida: %', p_strategy;
  END IF;

  SELECT COUNT(*)::integer
    INTO v_pending_count
  FROM public.loan_installments li
  WHERE li.loan_id = p_loan_id
    AND li.user_id = v_user_id
    AND li.status = 'pending';

  IF v_pending_count = 0 THEN
    RAISE EXCEPTION 'Este financiamento não possui parcelas em aberto';
  END IF;

  IF p_strategy = 'reduce_term' THEN
    IF p_installments_to_settle IS NULL
       OR p_installments_to_settle < 1
       OR p_installments_to_settle > v_pending_count THEN
      RAISE EXCEPTION 'Quantidade de parcelas a abater deve estar entre 1 e %', v_pending_count;
    END IF;

    UPDATE public.loan_installments
    SET status = 'amortized',
        paid_on = NULL,
        paid_amount_cents = NULL
    WHERE id IN (
      SELECT li.id
      FROM public.loan_installments li
      WHERE li.loan_id = p_loan_id
        AND li.user_id = v_user_id
        AND li.status = 'pending'
      ORDER BY li.installment_number DESC
      LIMIT p_installments_to_settle
    );

    v_reduced := p_installments_to_settle;
  ELSE
    IF p_new_installment_cents IS NULL OR p_new_installment_cents <= 0 THEN
      RAISE EXCEPTION 'Informe o novo valor da parcela (maior que zero)';
    END IF;

    UPDATE public.loan_installments
    SET amount_cents = p_new_installment_cents
    WHERE loan_id = p_loan_id
      AND user_id = v_user_id
      AND status = 'pending';

    UPDATE public.loans
    SET installment_amount_cents = p_new_installment_cents
    WHERE id = p_loan_id
      AND user_id = v_user_id;

    v_reduced := 0;
  END IF;

  INSERT INTO public.loan_extra_payments (
    id, user_id, loan_id, payment_date, competence_month,
    amount_cents, strategy, installments_reduced, notes
  ) VALUES (
    v_payment_id, v_user_id, p_loan_id, v_payment_date,
    date_trunc('month', v_payment_date)::date,
    p_amount_cents, p_strategy, v_reduced, p_notes
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.loan_installments li
    WHERE li.loan_id = p_loan_id
      AND li.user_id = v_user_id
      AND li.status = 'pending'
  ) THEN
    UPDATE public.loans
    SET status = 'settled'
    WHERE id = p_loan_id AND user_id = v_user_id;
  END IF;

  RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_loan_amortization(uuid, bigint, text, integer, bigint, date, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_loan_amortization(uuid, bigint, text, integer, bigint, date, text, uuid) TO authenticated;

-- 5. Edita descrição/categoria de compra no cartão mantendo parcelas sincronizadas
CREATE OR REPLACE FUNCTION public.update_card_purchase_details(
  p_purchase_id uuid,
  p_description text,
  p_category_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  IF char_length(trim(COALESCE(p_description, ''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Descrição deve ter entre 1 e 80 caracteres';
  END IF;

  UPDATE public.card_purchases
  SET description = trim(p_description),
      category_id = p_category_id
  WHERE id = p_purchase_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compra não encontrada';
  END IF;

  UPDATE public.card_installments
  SET category_id = p_category_id
  WHERE purchase_id = p_purchase_id AND user_id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_card_purchase_details(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_card_purchase_details(uuid, text, uuid) TO authenticated;
