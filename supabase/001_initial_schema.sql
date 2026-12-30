-- =============================================================================
-- FOLGA — Schema Inicial Idempotente (Supabase / PostgreSQL 15+)
-- Valores monetários sempre em centavos inteiros (bigint).
-- Datas financeiras e competências sempre em `date` (meses sempre no dia 01).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Funções utilitárias
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tabelas
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  opening_balance_cents bigint NOT NULL DEFAULT 0,
  balance_start_date date NOT NULL DEFAULT current_date,
  theme text NOT NULL DEFAULT 'system'
    CHECK (theme IN ('light', 'dark', 'system')),
  default_card_start_mode text NOT NULL DEFAULT 'current'
    CHECK (default_card_start_mode IN ('current', 'next')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  kind text NOT NULL CHECK (kind IN ('expense', 'income', 'both')),
  icon text NOT NULL DEFAULT 'tag' CHECK (char_length(trim(icon)) BETWEEN 1 AND 40),
  color text NOT NULL DEFAULT '#163300' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer NOT NULL DEFAULT 0,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_categories_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  color text NOT NULL DEFAULT '#163300' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer NOT NULL DEFAULT 0,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cards_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.recurring_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('expense', 'income')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 80),
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  due_day smallint NULL CHECK (due_day BETWEEN 1 AND 31),
  start_month date NOT NULL CHECK (EXTRACT(DAY FROM start_month) = 1),
  end_month date NULL CHECK (end_month IS NULL OR EXTRACT(DAY FROM end_month) = 1),
  is_active boolean NOT NULL DEFAULT true,
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_month IS NULL OR end_month >= start_month),
  CONSTRAINT uq_recurring_rules_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('expense', 'income')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 80),
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  recurring_rule_id uuid NULL REFERENCES public.recurring_rules(id) ON DELETE SET NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  competence_month date NOT NULL CHECK (EXTRACT(DAY FROM competence_month) = 1),
  occurred_on date NOT NULL,
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid')),
  paid_on date NULL,
  is_override boolean NOT NULL DEFAULT false,
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'paid' AND paid_on IS NOT NULL) OR
    (status = 'pending' AND paid_on IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.card_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id uuid NOT NULL,
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 80),
  input_mode text NOT NULL DEFAULT 'total' CHECK (input_mode IN ('total', 'installment')),
  total_cents bigint NOT NULL CHECK (total_cents > 0),
  installments_count smallint NOT NULL CHECK (installments_count BETWEEN 1 AND 24),
  start_month date NOT NULL CHECK (EXTRACT(DAY FROM start_month) = 1),
  purchased_on date NOT NULL DEFAULT current_date,
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_card_purchases_card
    FOREIGN KEY (card_id, user_id) REFERENCES public.cards(id, user_id) ON DELETE RESTRICT,
  CONSTRAINT uq_card_purchases_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.card_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL,
  card_id uuid NOT NULL,
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  installment_number smallint NOT NULL CHECK (installment_number BETWEEN 1 AND 24),
  installments_count smallint NOT NULL CHECK (installments_count BETWEEN 1 AND 24),
  billing_month date NOT NULL CHECK (EXTRACT(DAY FROM billing_month) = 1),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  is_override boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (installment_number <= installments_count),
  CONSTRAINT uq_card_installments_purchase_number UNIQUE (purchase_id, installment_number),
  CONSTRAINT fk_card_installments_purchase
    FOREIGN KEY (purchase_id, user_id) REFERENCES public.card_purchases(id, user_id) ON DELETE CASCADE,
  CONSTRAINT fk_card_installments_card
    FOREIGN KEY (card_id, user_id) REFERENCES public.cards(id, user_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.card_bill_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id uuid NOT NULL,
  billing_month date NOT NULL CHECK (EXTRACT(DAY FROM billing_month) = 1),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('open', 'paid')),
  paid_amount_cents bigint NOT NULL CHECK (paid_amount_cents >= 0),
  paid_on date NULL,
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'paid' AND paid_on IS NOT NULL) OR
    (status = 'open' AND paid_on IS NULL)
  ),
  CONSTRAINT uq_card_bill_payments_card_month UNIQUE (card_id, billing_month),
  CONSTRAINT fk_card_bill_payments_card
    FOREIGN KEY (card_id, user_id) REFERENCES public.cards(id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  installment_amount_cents bigint NOT NULL CHECK (installment_amount_cents > 0),
  total_installments integer NOT NULL CHECK (total_installments BETWEEN 1 AND 480),
  initial_paid_installments integer NOT NULL DEFAULT 0
    CHECK (initial_paid_installments >= 0 AND initial_paid_installments <= total_installments),
  start_month date NOT NULL CHECK (EXTRACT(DAY FROM start_month) = 1),
  due_day smallint NULL CHECK (due_day BETWEEN 1 AND 31),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled', 'archived')),
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_loans_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.loan_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id uuid NOT NULL,
  installment_number integer NOT NULL CHECK (installment_number BETWEEN 1 AND 480),
  due_month date NOT NULL CHECK (EXTRACT(DAY FROM due_month) = 1),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'amortized')),
  origin text NOT NULL DEFAULT 'app' CHECK (origin IN ('preexisting', 'app')),
  paid_on date NULL,
  paid_amount_cents bigint NULL CHECK (paid_amount_cents IS NULL OR paid_amount_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'paid' AND (
      origin = 'preexisting' OR (paid_on IS NOT NULL AND paid_amount_cents IS NOT NULL)
    )) OR status <> 'paid'
  ),
  CONSTRAINT uq_loan_installments_loan_number UNIQUE (loan_id, installment_number),
  CONSTRAINT fk_loan_installments_loan
    FOREIGN KEY (loan_id, user_id) REFERENCES public.loans(id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.loan_extra_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id uuid NOT NULL,
  payment_date date NOT NULL DEFAULT current_date,
  competence_month date NOT NULL CHECK (EXTRACT(DAY FROM competence_month) = 1),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  strategy text NOT NULL DEFAULT 'reduce_term' CHECK (strategy IN ('reduce_term', 'reduce_amount')),
  installments_reduced integer NOT NULL DEFAULT 0 CHECK (installments_reduced >= 0),
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_loan_extra_payments_loan
    FOREIGN KEY (loan_id, user_id) REFERENCES public.loans(id, user_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 3. Índices de unicidade e performance
-- -----------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_user_name_kind
  ON public.categories (user_id, lower(trim(name)), kind);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cards_user_active_name
  ON public.cards (user_id, lower(trim(name)))
  WHERE is_archived = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_recurring_month
  ON public.transactions (recurring_rule_id, competence_month)
  WHERE recurring_rule_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_categories_user_sort
  ON public.categories (user_id, is_archived, kind, sort_order);

CREATE INDEX IF NOT EXISTS idx_cards_user_sort
  ON public.cards (user_id, is_archived, sort_order);

CREATE INDEX IF NOT EXISTS idx_recurring_rules_user_active
  ON public.recurring_rules (user_id, is_active, start_month);

CREATE INDEX IF NOT EXISTS idx_transactions_user_month
  ON public.transactions (user_id, competence_month, status);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category
  ON public.transactions (user_id, competence_month, category_id);

CREATE INDEX IF NOT EXISTS idx_transactions_user_paid_on
  ON public.transactions (user_id, paid_on)
  WHERE status = 'paid';

CREATE INDEX IF NOT EXISTS idx_card_purchases_user_card
  ON public.card_purchases (user_id, card_id, start_month);

CREATE INDEX IF NOT EXISTS idx_card_installments_user_month
  ON public.card_installments (user_id, billing_month, card_id);

CREATE INDEX IF NOT EXISTS idx_card_installments_user_category
  ON public.card_installments (user_id, billing_month, category_id);

CREATE INDEX IF NOT EXISTS idx_card_bill_payments_user_month
  ON public.card_bill_payments (user_id, billing_month, status);

CREATE INDEX IF NOT EXISTS idx_loans_user_status
  ON public.loans (user_id, status);

CREATE INDEX IF NOT EXISTS idx_loan_installments_user_month
  ON public.loan_installments (user_id, due_month, status);

CREATE INDEX IF NOT EXISTS idx_loan_installments_loan_status
  ON public.loan_installments (loan_id, status, installment_number);

CREATE INDEX IF NOT EXISTS idx_loan_extra_payments_user_month
  ON public.loan_extra_payments (user_id, competence_month);

-- -----------------------------------------------------------------------------
-- 4. Triggers de updated_at
-- -----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cards_updated_at ON public.cards;
CREATE TRIGGER trg_cards_updated_at
  BEFORE UPDATE ON public.cards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_recurring_rules_updated_at ON public.recurring_rules;
CREATE TRIGGER trg_recurring_rules_updated_at
  BEFORE UPDATE ON public.recurring_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_card_purchases_updated_at ON public.card_purchases;
CREATE TRIGGER trg_card_purchases_updated_at
  BEFORE UPDATE ON public.card_purchases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_card_installments_updated_at ON public.card_installments;
CREATE TRIGGER trg_card_installments_updated_at
  BEFORE UPDATE ON public.card_installments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_card_bill_payments_updated_at ON public.card_bill_payments;
CREATE TRIGGER trg_card_bill_payments_updated_at
  BEFORE UPDATE ON public.card_bill_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_loans_updated_at ON public.loans;
CREATE TRIGGER trg_loans_updated_at
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_loan_installments_updated_at ON public.loan_installments;
CREATE TRIGGER trg_loan_installments_updated_at
  BEFORE UPDATE ON public.loan_installments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) estrito por usuário
-- -----------------------------------------------------------------------------

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_bill_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_extra_payments ENABLE ROW LEVEL SECURITY;

-- user_settings
DROP POLICY IF EXISTS user_settings_select ON public.user_settings;
CREATE POLICY user_settings_select ON public.user_settings
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS user_settings_insert ON public.user_settings;
CREATE POLICY user_settings_insert ON public.user_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS user_settings_update ON public.user_settings;
CREATE POLICY user_settings_update ON public.user_settings
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS user_settings_delete ON public.user_settings;
CREATE POLICY user_settings_delete ON public.user_settings
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- categories
DROP POLICY IF EXISTS categories_select ON public.categories;
CREATE POLICY categories_select ON public.categories
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS categories_insert ON public.categories;
CREATE POLICY categories_insert ON public.categories
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS categories_update ON public.categories;
CREATE POLICY categories_update ON public.categories
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS categories_delete ON public.categories;
CREATE POLICY categories_delete ON public.categories
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- cards
DROP POLICY IF EXISTS cards_select ON public.cards;
CREATE POLICY cards_select ON public.cards
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS cards_insert ON public.cards;
CREATE POLICY cards_insert ON public.cards
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS cards_update ON public.cards;
CREATE POLICY cards_update ON public.cards
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS cards_delete ON public.cards;
CREATE POLICY cards_delete ON public.cards
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- recurring_rules
DROP POLICY IF EXISTS recurring_rules_select ON public.recurring_rules;
CREATE POLICY recurring_rules_select ON public.recurring_rules
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS recurring_rules_insert ON public.recurring_rules;
CREATE POLICY recurring_rules_insert ON public.recurring_rules
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS recurring_rules_update ON public.recurring_rules;
CREATE POLICY recurring_rules_update ON public.recurring_rules
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS recurring_rules_delete ON public.recurring_rules;
CREATE POLICY recurring_rules_delete ON public.recurring_rules
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- transactions
DROP POLICY IF EXISTS transactions_select ON public.transactions;
CREATE POLICY transactions_select ON public.transactions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS transactions_insert ON public.transactions;
CREATE POLICY transactions_insert ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
    AND (recurring_rule_id IS NULL OR EXISTS (
      SELECT 1 FROM public.recurring_rules r
      WHERE r.id = recurring_rule_id AND r.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS transactions_update ON public.transactions;
CREATE POLICY transactions_update ON public.transactions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
    AND (recurring_rule_id IS NULL OR EXISTS (
      SELECT 1 FROM public.recurring_rules r
      WHERE r.id = recurring_rule_id AND r.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS transactions_delete ON public.transactions;
CREATE POLICY transactions_delete ON public.transactions
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- card_purchases
DROP POLICY IF EXISTS card_purchases_select ON public.card_purchases;
CREATE POLICY card_purchases_select ON public.card_purchases
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS card_purchases_insert ON public.card_purchases;
CREATE POLICY card_purchases_insert ON public.card_purchases
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS card_purchases_update ON public.card_purchases;
CREATE POLICY card_purchases_update ON public.card_purchases
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS card_purchases_delete ON public.card_purchases;
CREATE POLICY card_purchases_delete ON public.card_purchases
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- card_installments
DROP POLICY IF EXISTS card_installments_select ON public.card_installments;
CREATE POLICY card_installments_select ON public.card_installments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS card_installments_insert ON public.card_installments;
CREATE POLICY card_installments_insert ON public.card_installments
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS card_installments_update ON public.card_installments;
CREATE POLICY card_installments_update ON public.card_installments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS card_installments_delete ON public.card_installments;
CREATE POLICY card_installments_delete ON public.card_installments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- card_bill_payments
DROP POLICY IF EXISTS card_bill_payments_select ON public.card_bill_payments;
CREATE POLICY card_bill_payments_select ON public.card_bill_payments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS card_bill_payments_insert ON public.card_bill_payments;
CREATE POLICY card_bill_payments_insert ON public.card_bill_payments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS card_bill_payments_update ON public.card_bill_payments;
CREATE POLICY card_bill_payments_update ON public.card_bill_payments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS card_bill_payments_delete ON public.card_bill_payments;
CREATE POLICY card_bill_payments_delete ON public.card_bill_payments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- loans
DROP POLICY IF EXISTS loans_select ON public.loans;
CREATE POLICY loans_select ON public.loans
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loans_insert ON public.loans;
CREATE POLICY loans_insert ON public.loans
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS loans_update ON public.loans;
CREATE POLICY loans_update ON public.loans
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
    ))
  );
DROP POLICY IF EXISTS loans_delete ON public.loans;
CREATE POLICY loans_delete ON public.loans
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- loan_installments
DROP POLICY IF EXISTS loan_installments_select ON public.loan_installments;
CREATE POLICY loan_installments_select ON public.loan_installments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_installments_insert ON public.loan_installments;
CREATE POLICY loan_installments_insert ON public.loan_installments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_installments_update ON public.loan_installments;
CREATE POLICY loan_installments_update ON public.loan_installments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_installments_delete ON public.loan_installments;
CREATE POLICY loan_installments_delete ON public.loan_installments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- loan_extra_payments
DROP POLICY IF EXISTS loan_extra_payments_select ON public.loan_extra_payments;
CREATE POLICY loan_extra_payments_select ON public.loan_extra_payments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_extra_payments_insert ON public.loan_extra_payments;
CREATE POLICY loan_extra_payments_insert ON public.loan_extra_payments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_extra_payments_update ON public.loan_extra_payments;
CREATE POLICY loan_extra_payments_update ON public.loan_extra_payments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS loan_extra_payments_delete ON public.loan_extra_payments;
CREATE POLICY loan_extra_payments_delete ON public.loan_extra_payments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 6. Seed padrão por usuário (privado, disparado no signup + backfill seguro)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.seed_user_defaults(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_settings (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  -- Só semeia categorias se o usuário ainda não tiver nenhuma (não ressuscita excluídas)
  IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.user_id = p_user_id) THEN
    INSERT INTO public.categories (user_id, name, kind, icon, color, sort_order)
    VALUES
      (p_user_id, 'Água', 'expense', 'droplets', '#2B6CB0', 10),
      (p_user_id, 'Luz', 'expense', 'zap', '#B4690E', 20),
      (p_user_id, 'Internet', 'expense', 'wifi', '#4C51BF', 30),
      (p_user_id, 'Mercado', 'expense', 'shopping-basket', '#1F6B2E', 40),
      (p_user_id, 'Moradia', 'expense', 'home', '#163300', 50),
      (p_user_id, 'Transporte', 'expense', 'car', '#4A5568', 60),
      (p_user_id, 'Alimentação', 'expense', 'utensils', '#C84B31', 70),
      (p_user_id, 'Lazer', 'expense', 'sparkles', '#8B5CF6', 80),
      (p_user_id, 'Saúde', 'expense', 'heart-pulse', '#B91C1C', 90),
      (p_user_id, 'Financiamento', 'expense', 'landmark', '#334155', 100),
      (p_user_id, 'Outros', 'expense', 'tag', '#64748B', 110),
      (p_user_id, 'Salário', 'income', 'wallet', '#166534', 10),
      (p_user_id, 'Renda Extra', 'income', 'plus-circle', '#1F6B2E', 20),
      (p_user_id, 'Reembolso', 'income', 'rotate-ccw', '#0F766E', 30),
      (p_user_id, 'Outros', 'income', 'tag', '#64748B', 40)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_user_defaults(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.seed_user_defaults(NEW.id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill idempotente para contas já criadas antes de rodar este script
DO $$
DECLARE
  v_user record;
BEGIN
  FOR v_user IN SELECT id FROM auth.users LOOP
    PERFORM public.seed_user_defaults(v_user.id);
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. RPCs atômicas da fundação (SECURITY INVOKER, respeitam RLS)
-- -----------------------------------------------------------------------------

-- Materializa contas fixas e receitas recorrentes para o mês solicitado
CREATE OR REPLACE FUNCTION public.ensure_month_entries(p_month date)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
  v_last_day integer;
  v_inserted integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  v_last_day := EXTRACT(DAY FROM (v_month + interval '1 month' - interval '1 day'))::int;

  INSERT INTO public.transactions (
    user_id, kind, title, category_id, recurring_rule_id,
    amount_cents, competence_month, occurred_on, status, paid_on, is_override, notes
  )
  SELECT
    v_user_id,
    r.kind,
    r.title,
    r.category_id,
    r.id,
    r.amount_cents,
    v_month,
    make_date(
      EXTRACT(YEAR FROM v_month)::int,
      EXTRACT(MONTH FROM v_month)::int,
      CASE WHEN r.due_day IS NULL THEN 1 ELSE LEAST(r.due_day::int, v_last_day) END
    ),
    'pending',
    NULL,
    false,
    r.notes
  FROM public.recurring_rules r
  WHERE r.user_id = v_user_id
    AND r.is_active = true
    AND r.start_month <= v_month
    AND (r.end_month IS NULL OR r.end_month >= v_month)
  ON CONFLICT (recurring_rule_id, competence_month)
    WHERE recurring_rule_id IS NOT NULL
    DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_month_entries(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_month_entries(date) TO authenticated;

-- Cria compra parcelada no cartão + parcelas 1/N..N/N atomicamente
-- Resto da divisão de centavos vai para a 1ª parcela.
CREATE OR REPLACE FUNCTION public.create_card_purchase(
  p_card_id uuid,
  p_category_id uuid,
  p_description text,
  p_input_mode text,
  p_amount_cents bigint,
  p_installments_count smallint,
  p_start_month date,
  p_purchased_on date DEFAULT current_date,
  p_notes text DEFAULT NULL,
  p_purchase_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_purchase_id uuid := COALESCE(p_purchase_id, gen_random_uuid());
  v_start_month date := date_trunc('month', p_start_month)::date;
  v_total_cents bigint;
  v_base_cents bigint;
  v_rem_cents bigint;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '28000';
  END IF;

  IF p_input_mode NOT IN ('total', 'installment') THEN
    RAISE EXCEPTION 'input_mode inválido: %', p_input_mode;
  END IF;

  IF p_installments_count < 1 OR p_installments_count > 24 THEN
    RAISE EXCEPTION 'Número de parcelas deve estar entre 1 e 24';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Valor em centavos deve ser maior que zero';
  END IF;

  IF p_input_mode = 'total' AND p_amount_cents < p_installments_count THEN
    RAISE EXCEPTION 'Valor total menor que 1 centavo por parcela';
  END IF;

  -- Idempotência por UUID gerado no client
  IF EXISTS (
    SELECT 1 FROM public.card_purchases
    WHERE id = v_purchase_id AND user_id = v_user_id
  ) THEN
    RETURN v_purchase_id;
  END IF;

  IF p_input_mode = 'total' THEN
    v_total_cents := p_amount_cents;
    v_base_cents := p_amount_cents / p_installments_count::bigint;
    v_rem_cents := p_amount_cents % p_installments_count::bigint;
  ELSE
    v_total_cents := p_amount_cents * p_installments_count::bigint;
    v_base_cents := p_amount_cents;
    v_rem_cents := 0;
  END IF;

  INSERT INTO public.card_purchases (
    id, user_id, card_id, category_id, description,
    input_mode, total_cents, installments_count,
    start_month, purchased_on, notes
  ) VALUES (
    v_purchase_id, v_user_id, p_card_id, p_category_id, trim(p_description),
    p_input_mode, v_total_cents, p_installments_count,
    v_start_month, p_purchased_on, p_notes
  );

  INSERT INTO public.card_installments (
    user_id, purchase_id, card_id, category_id,
    installment_number, installments_count, billing_month, amount_cents, is_override
  )
  SELECT
    v_user_id,
    v_purchase_id,
    p_card_id,
    p_category_id,
    gs.n::smallint,
    p_installments_count,
    (v_start_month + make_interval(months => gs.n - 1))::date,
    v_base_cents + CASE WHEN gs.n = 1 THEN v_rem_cents ELSE 0 END,
    false
  FROM generate_series(1, p_installments_count::int) AS gs(n);

  RETURN v_purchase_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_card_purchase(uuid, uuid, text, text, bigint, smallint, date, date, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_card_purchase(uuid, uuid, text, text, bigint, smallint, date, date, text, uuid) TO authenticated;
