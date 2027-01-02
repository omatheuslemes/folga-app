-- =============================================================================
-- FOLGA — 004: Remoção completa do módulo de Contas Fixas / Recorrências
-- Idempotente. Preserva integralmente os scripts históricos 001, 002 e 003.
-- Recria explicitamente as policies RLS transactions_insert e
-- transactions_update, que referenciavam recurring_rule_id / recurring_rules.
-- =============================================================================

BEGIN;

-- 1. Remove as 3 RPCs exclusivas de recorrências
DROP FUNCTION IF EXISTS public.ensure_month_entries(date);
DROP FUNCTION IF EXISTS public.update_recurring_rule_scope(uuid, date, text, text, uuid, bigint, smallint, text);
DROP FUNCTION IF EXISTS public.stop_recurring_rule(uuid, date, boolean);

-- 2. Remove o índice único parcial e as colunas de recorrência em public.transactions
--    Nota: card_installments.is_override NÃO é afetado e permanece intacto.
DROP INDEX IF EXISTS public.uq_transactions_recurring_month;

ALTER TABLE public.transactions
  DROP COLUMN IF EXISTS recurring_rule_id CASCADE;

ALTER TABLE public.transactions
  DROP COLUMN IF EXISTS is_override CASCADE;

-- 3. Recria explicitamente as policies RLS de public.transactions derrubadas
--    pelo CASCADE ao remover recurring_rule_id (mantendo isolamento por usuário
--    e validação de posse de category_id).
DROP POLICY IF EXISTS transactions_insert ON public.transactions;
CREATE POLICY transactions_insert ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = (SELECT auth.uid())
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
  );

-- 4. Remove a tabela public.recurring_rules (triggers, índices e policies)
DROP TABLE IF EXISTS public.recurring_rules CASCADE;

-- 5. Atualiza o cache de schema do PostgREST
NOTIFY pgrst, 'reload schema';

COMMIT;

-- =============================================================================
-- Conferência pós-execução (fora da transação)
-- Esperado: 10 tabelas em public e 4 policies em public.transactions.
-- =============================================================================

SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

SELECT policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'transactions'
ORDER BY policyname;
