# Banco de Dados e RLS

O schema do Folga fica em [`../supabase/`](../supabase/), distribuído em três scripts idempotentes para **PostgreSQL 15+ (Supabase)**:

1. [`../supabase/001_initial_schema.sql`](../supabase/001_initial_schema.sql) — tabelas, índices, triggers, RLS, seed e RPCs iniciais.
2. [`../supabase/002_loans_and_balance_rpcs.sql`](../supabase/002_loans_and_balance_rpcs.sql) — RPCs de saldo, financiamentos e edição de compra no cartão.
3. [`../supabase/003_recurring_rpcs.sql`](../supabase/003_recurring_rpcs.sql) — RPCs de edição com escopo/split e encerramento de recorrências.

**Convenções globais:**
- Valores monetários em **centavos inteiros (`bigint`)**.
- Datas financeiras em **`date`**; competências mensais sempre no **dia 01** (`CHECK (EXTRACT(DAY FROM ...) = 1)`).
- Isolamento estrito por `user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE` com chaves compostas `(id, user_id)` para impedir vínculos cruzados entre usuários.

---

## Diagrama ERD (Mermaid)

```mermaid
erDiagram
    AUTH_USERS ||--o| USER_SETTINGS : "user_id"
    AUTH_USERS ||--o{ CATEGORIES : "possui"
    AUTH_USERS ||--o{ CARDS : "possui"
    AUTH_USERS ||--o{ RECURRING_RULES : "possui"
    AUTH_USERS ||--o{ TRANSACTIONS : "possui"
    AUTH_USERS ||--o{ CARD_PURCHASES : "possui"
    AUTH_USERS ||--o{ LOANS : "possui"

    CATEGORIES ||--o{ RECURRING_RULES : "classifica (SET NULL)"
    CATEGORIES ||--o{ TRANSACTIONS : "classifica (SET NULL)"
    CATEGORIES ||--o{ CARD_PURCHASES : "classifica (SET NULL)"
    CATEGORIES ||--o{ CARD_INSTALLMENTS : "classifica (SET NULL)"
    CATEGORIES ||--o{ LOANS : "classifica (SET NULL)"

    RECURRING_RULES ||--o{ TRANSACTIONS : "materializa (SET NULL)"

    CARDS ||--o{ CARD_PURCHASES : "RESTRICT"
    CARDS ||--o{ CARD_INSTALLMENTS : "RESTRICT"
    CARDS ||--o{ CARD_BILL_PAYMENTS : "CASCADE"
    CARD_PURCHASES ||--o{ CARD_INSTALLMENTS : "CASCADE"

    LOANS ||--o{ LOAN_INSTALLMENTS : "CASCADE"
    LOANS ||--o{ LOAN_EXTRA_PAYMENTS : "CASCADE"

    USER_SETTINGS {
        uuid user_id PK
        bigint opening_balance_cents
        date balance_start_date
        text theme
        text default_card_start_mode
    }
    CATEGORIES {
        uuid id PK
        uuid user_id FK
        text name
        text kind
        text icon
        text color
        int sort_order
        bool is_archived
    }
    CARDS {
        uuid id PK
        uuid user_id FK
        text name
        text color
        int sort_order
        bool is_archived
    }
    RECURRING_RULES {
        uuid id PK
        uuid user_id FK
        text kind
        text title
        uuid category_id FK
        bigint amount_cents
        smallint due_day
        date start_month
        date end_month
        bool is_active
    }
    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        text kind
        text title
        uuid category_id FK
        uuid recurring_rule_id FK
        bigint amount_cents
        date competence_month
        date occurred_on
        text status
        date paid_on
        bool is_override
    }
    CARD_PURCHASES {
        uuid id PK
        uuid user_id FK
        uuid card_id FK
        uuid category_id FK
        text description
        text input_mode
        bigint total_cents
        smallint installments_count
        date start_month
        date purchased_on
    }
    CARD_INSTALLMENTS {
        uuid id PK
        uuid user_id FK
        uuid purchase_id FK
        uuid card_id FK
        uuid category_id FK
        smallint installment_number
        smallint installments_count
        date billing_month
        bigint amount_cents
        bool is_override
    }
    CARD_BILL_PAYMENTS {
        uuid id PK
        uuid user_id FK
        uuid card_id FK
        date billing_month
        text status
        bigint paid_amount_cents
        date paid_on
    }
    LOANS {
        uuid id PK
        uuid user_id FK
        text name
        uuid category_id FK
        bigint installment_amount_cents
        int total_installments
        int initial_paid_installments
        date start_month
        smallint due_day
        text status
    }
    LOAN_INSTALLMENTS {
        uuid id PK
        uuid user_id FK
        uuid loan_id FK
        int installment_number
        date due_month
        bigint amount_cents
        text status
        text origin
        date paid_on
        bigint paid_amount_cents
    }
    LOAN_EXTRA_PAYMENTS {
        uuid id PK
        uuid user_id FK
        uuid loan_id FK
        date payment_date
        date competence_month
        bigint amount_cents
        text strategy
        int installments_reduced
    }
```

---

## Tabelas (`public`)

| Tabela | Colunas-chave e regras (`CHECK` / `UNIQUE`) |
| --- | --- |
| `user_settings` | `user_id` (PK), `opening_balance_cents` (`bigint`, padrão `0`), `balance_start_date`, `theme` (`light\|dark\|system`), `default_card_start_mode` (`current\|next`). |
| `categories` | `name` (1–40 chars), `kind` (`expense\|income\|both`), `icon`, `color` (`^#[0-9A-Fa-f]{6}$`), `sort_order`, `is_archived`. Unique `(id, user_id)` e índice único `(user_id, lower(trim(name)), kind)`. |
| `cards` | `name` (1–40 chars), `color` (hex), `sort_order`, `is_archived`. Unique `(id, user_id)` e índice único parcial `WHERE is_archived = false`. |
| `recurring_rules` | `kind` (`expense\|income`), `title` (1–80 chars), `amount_cents > 0`, `due_day` (1–31, opcional), `start_month` / `end_month` (dia 01; `end_month >= start_month`), `is_active`, `notes` (≤300). Unique `(id, user_id)`. |
| `transactions` | `kind`, `title`, `recurring_rule_id`, `amount_cents > 0`, `competence_month` (dia 01), `occurred_on`, `status` (`pending\|paid`), `paid_on` (obrigatório se `paid`, nulo se `pending`), `is_override`, `notes`. Índice único parcial `(recurring_rule_id, competence_month) WHERE recurring_rule_id IS NOT NULL`. |
| `card_purchases` | `card_id` (FK composta `RESTRICT`), `description` (1–80 chars), `input_mode` (`total\|installment`), `total_cents > 0`, `installments_count` (1–24), `start_month` (dia 01), `purchased_on`, `notes`. Unique `(id, user_id)`. |
| `card_installments` | `purchase_id` (FK composta `CASCADE`), `card_id` (FK composta `RESTRICT`), `installment_number` (1–24 e `<= installments_count`), `billing_month` (dia 01), `amount_cents > 0`, `is_override`. Unique `(purchase_id, installment_number)`. |
| `card_bill_payments` | `card_id` (FK composta `CASCADE`), `billing_month` (dia 01), `status` (`open\|paid`), `paid_amount_cents >= 0`, `paid_on` (coerente com `status`), `notes`. Unique `(card_id, billing_month)`. |
| `loans` | `name` (1–80 chars), `installment_amount_cents > 0`, `total_installments` (1–480), `initial_paid_installments` (`0..total_installments`), `start_month` (dia 01), `due_day` (1–31, opcional), `status` (`active\|settled\|archived`), `notes`. Unique `(id, user_id)`. |
| `loan_installments` | `loan_id` (FK composta `CASCADE`), `installment_number` (1–480), `due_month` (dia 01), `amount_cents > 0`, `status` (`pending\|paid\|amortized`), `origin` (`preexisting\|app`), `paid_on`, `paid_amount_cents`. Para `origin = 'app'` e `status = 'paid'`, exige `paid_on` e `paid_amount_cents`. Unique `(loan_id, installment_number)`. |
| `loan_extra_payments` | `loan_id` (FK composta `CASCADE`), `payment_date`, `competence_month` (dia 01), `amount_cents > 0`, `strategy` (`reduce_term\|reduce_amount`), `installments_reduced >= 0`, `notes`. Tabela append-only (sem `updated_at`). |

---

## Índices principais

Além dos índices de unicidade acima, existem índices B-Tree voltados às consultas mensais e de saldo:
- `idx_categories_user_sort`, `idx_cards_user_sort`, `idx_recurring_rules_user_active`
- `idx_transactions_user_month`, `idx_transactions_user_category`, `idx_transactions_user_paid_on` (parcial `WHERE status = 'paid'`)
- `idx_card_purchases_user_card`, `idx_card_installments_user_month`, `idx_card_installments_user_category`, `idx_card_bill_payments_user_month`
- `idx_loans_user_status`, `idx_loan_installments_user_month`, `idx_loan_installments_loan_status`, `idx_loan_extra_payments_user_month`

---

## Triggers e seed automático

1. **`set_updated_at()`**: anexado em `BEFORE UPDATE` nas 10 tabelas mutáveis (todas exceto `loan_extra_payments`).
2. **`on_auth_user_created`** (em `auth.users`) → **`handle_new_user()`** → **`seed_user_defaults(p_user_id)`**:
   - Funções `SECURITY DEFINER` com `SET search_path = ''` e `REVOKE ALL FROM PUBLIC, anon, authenticated`.
   - Cria o registro em `user_settings` (`ON CONFLICT DO NOTHING`).
   - Se o usuário ainda não possuir nenhuma categoria (não ressuscita categorias excluídas), insere **15 categorias padrão**:
     - **11 de despesa:** Água, Luz, Internet, Mercado, Moradia, Transporte, Alimentação, Lazer, Saúde, Financiamento, Outros.
     - **4 de receita:** Salário, Renda Extra, Reembolso, Outros.
   - O script `001_initial_schema.sql` inclui também um *backfill* idempotente para usuários criados antes da execução.

---

## Row Level Security (RLS)

O RLS está **habilitado nas 11 tabelas**, com quatro políticas por tabela (`*_select`, `*_insert`, `*_update`, `*_delete`) restritas à role `authenticated`:

- Expressão base: `(SELECT auth.uid()) = user_id` (uso de subquery para avaliação otimizada pelo planner).
- Nas tabelas que aceitam `category_id` (`recurring_rules`, `transactions`, `card_purchases`, `card_installments`, `loans`), as políticas `INSERT` e `UPDATE` validam via `EXISTS` que a categoria pertence ao próprio `auth.uid()`.
- Em `transactions`, também valida que `recurring_rule_id` (quando não nulo) pertence ao próprio usuário.

---

## Permissões `GRANT` (importante em produção)

As políticas RLS controlam **quais linhas** o usuário vê, mas **não substituem** os privilégios SQL (`GRANT`) nas tabelas. Projetos Supabase com privilégios restritos no schema `public` retornam **`403 (Forbidden)`** se não houver `GRANT` explícito para `authenticated`.

Execute este bloco complementar após os três scripts SQL iniciais:

```sql
GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_settings,
  public.categories,
  public.cards,
  public.recurring_rules,
  public.transactions,
  public.card_purchases,
  public.card_installments,
  public.card_bill_payments,
  public.loans,
  public.loan_installments,
  public.loan_extra_payments
TO authenticated;

REVOKE ALL ON TABLE
  public.user_settings,
  public.categories,
  public.cards,
  public.recurring_rules,
  public.transactions,
  public.card_purchases,
  public.card_installments,
  public.card_bill_payments,
  public.loans,
  public.loan_installments,
  public.loan_extra_payments
FROM anon;

NOTIFY pgrst, 'reload schema';
```

Todas as 9 RPCs já definem `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;` e `GRANT EXECUTE ON FUNCTION ... TO authenticated;` nos arquivos `001`–`003`.

---

## Veja também
- [API: RPCs do Supabase e Rotas SPA](./api.md)
- [Instalação local](./instalacao.md)
- [Solução de problemas](./solucao-de-problemas.md)
