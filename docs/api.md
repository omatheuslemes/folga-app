# API: RPCs do Supabase e Rotas SPA

O Folga **não possui backend REST próprio**. Toda comunicação com o banco é feita diretamente pelo `@supabase/supabase-js` usando:
- **PostgREST** (CRUD simples em tabelas sob RLS) — veja [Banco de dados e RLS](./banco-de-dados.md);
- **6 funções RPC PostgreSQL** para operações atômicas, cálculos no servidor e regras de negócio críticas.

> [!NOTE]
> Todos os exemplos abaixo usam **UUIDs, nomes e valores fictícios**. Todas as RPCs exigem usuário autenticado (`auth.uid() IS NOT NULL`), usam `SECURITY INVOKER` (respeitando RLS), têm `SET search_path = ''`, e possuem `REVOKE ALL FROM PUBLIC, anon` + `GRANT EXECUTE TO authenticated`.

---

## Rotas do Frontend (SPA)

Definidas em [`../src/App.tsx`](../src/App.tsx):

| Rota | Acesso | Componente | Query params / comportamento |
| --- | --- | --- | --- |
| `/auth` | Pública | `AuthPage` | Login e cadastro por e-mail/senha. Redireciona para `/` se já autenticado. |
| `/` | Protegida | `OverviewPage` | Visão Geral (saldo atual, previsão do mês, pendências e categorias). |
| `/extrato` | Protegida | `StatementPage` | Extrato mensal unificado com filtros e baixa rápida. |
| `/cartoes` | Protegida | `CardsLoansPage` | Aba padrão: `cartoes`. Aceita `?tab=financiamentos`. |
| `/ajustes` | Protegida | `SettingsPage` | Aba padrão: `categorias`. Aceita `?tab=preferencias`. |
| `/fixas` | Protegida | `Navigate` | Redireciona para `/ajustes` (compatibilidade com links antigos). |
| `*` | Fallback | `Navigate` | Redireciona qualquer caminho desconhecido para `/`. |

Se `VITE_SUPABASE_URL` ou `VITE_SUPABASE_ANON_KEY` não estiverem configuradas corretamente, todas as rotas são substituídas pela tela `EnvSetupScreen`.

---

## Contrato das 6 RPCs do Supabase

### 1. `create_card_purchase`
*Origem:* `supabase/001_initial_schema.sql`

Cria uma compra no cartão (`card_purchases`) e suas parcelas `1/N..N/N` (`card_installments`) em uma única transação.

| Parâmetro | Tipo SQL | Obrigatório | Default | Descrição |
| --- | --- | --- | --- | --- |
| `p_card_id` | `uuid` | Sim | — | Cartão pertencente ao usuário. |
| `p_category_id` | `uuid` | Sim (aceita `null`) | — | Categoria da compra. |
| `p_description` | `text` | Sim | — | Descrição (1–80 chars, `trim`). |
| `p_input_mode` | `text` | Sim | — | `'total'` ou `'installment'`. |
| `p_amount_cents` | `bigint` | Sim | — | Valor total ou da parcela em centavos (`> 0`). |
| `p_installments_count` | `smallint` | Sim | — | Parcelas de `1` a `24`. |
| `p_start_month` | `date` | Sim | — | Mês da 1ª fatura (truncado para dia `01`). |
| `p_purchased_on` | `date` | Não | `current_date` | Data da compra. |
| `p_notes` | `text` | Não | `NULL` | Observações. |
| `p_purchase_id` | `uuid` | Não | `NULL` | UUID gerado no client para idempotência. |

- **Retorno:** `uuid` — ID da compra criada (ou já existente).
- **Regras:** no modo `'total'`, exige `p_amount_cents >= p_installments_count` e **soma o resto da divisão inteira na 1ª parcela**. No modo `'installment'`, `total_cents = p_amount_cents * p_installments_count`.
- **Idempotência:** se `p_purchase_id` já existir para o mesmo `user_id`, retorna esse UUID sem duplicar parcelas.

```ts
const { data, error } = await supabase.rpc('create_card_purchase', {
  p_card_id: '00000000-0000-4000-8000-000000000010',
  p_category_id: '00000000-0000-4000-8000-000000000020',
  p_description: 'Monitor exemplo',
  p_input_mode: 'total',
  p_amount_cents: 10000, // R$ 100,00 -> parcelas: 3334, 3333, 3333
  p_installments_count: 3,
  p_start_month: '2026-12-01',
  p_purchased_on: '2026-12-10',
  p_notes: null,
  p_purchase_id: '00000000-0000-4000-8000-000000000099',
});
// data: '00000000-0000-4000-8000-000000000099'
```

---

### 2. `get_cash_balance`
*Origem:* `supabase/002_loans_and_balance_rpcs.sql`

Calcula o saldo acumulado real diretamente no PostgreSQL, evitando truncamento no limite de 1.000 linhas do PostgREST.

- **Parâmetros:** nenhum.
- **Retorno:** `bigint` — saldo atual em centavos.
- **Fórmula:**
  `opening_balance_cents + SUM(entradas pagas) - SUM(saídas pagas) - SUM(faturas pagas) - SUM(parcelas de financiamento pagas com origin='app') - SUM(amortizações extras)`
  (considerando apenas registros com data `>= balance_start_date`).

```ts
const { data, error } = await supabase.rpc('get_cash_balance');
// data: 245075  (equivale a R$ 2.450,75)
```

---

### 3. `create_loan`
*Origem:* `supabase/002_loans_and_balance_rpcs.sql`

Cria um financiamento (`loans`) e todas as suas parcelas (`loan_installments`).

| Parâmetro | Tipo SQL | Obrigatório | Default | Descrição |
| --- | --- | --- | --- | --- |
| `p_name` | `text` | Sim | — | Nome (1–80 chars). |
| `p_installment_amount_cents` | `bigint` | Sim | — | Valor de cada parcela (`> 0`). |
| `p_total_installments` | `integer` | Sim | — | Total de parcelas (`1` a `480`). |
| `p_initial_paid_installments` | `integer` | Sim | — | Parcelas já pagas antes do app (`0..total`). |
| `p_first_pending_month` | `date` | Sim | — | Mês da primeira parcela em aberto (truncado para dia `01`). |
| `p_due_day` | `smallint` | Não | `NULL` | Dia de vencimento (`1`–`31`). |
| `p_category_id` | `uuid` | Não | `NULL` | Categoria associada. |
| `p_notes` | `text` | Não | `NULL` | Observações. |
| `p_loan_id` | `uuid` | Não | `NULL` | UUID gerado no client para idempotência. |

- **Retorno:** `uuid` — ID do financiamento.
- **Regras:** parcelas `1..p_initial_paid_installments` entram como `status='paid'` e `origin='preexisting'` (não afetam o saldo atual); demais entram como `status='pending'` e `origin='app'`. Se todas já estiverem pagas, o contrato nasce `'settled'`.

```ts
const { data, error } = await supabase.rpc('create_loan', {
  p_name: 'Financiamento Exemplo',
  p_installment_amount_cents: 85000, // R$ 850,00
  p_total_installments: 24,
  p_initial_paid_installments: 6,
  p_first_pending_month: '2026-12-01',
  p_due_day: 15,
  p_category_id: '00000000-0000-4000-8000-000000000021',
  p_notes: null,
  p_loan_id: '00000000-0000-4000-8000-000000000200',
});
// data: '00000000-0000-4000-8000-000000000200'
```

---

### 4. `toggle_loan_installment`
*Origem:* `supabase/002_loans_and_balance_rpcs.sql`

Dá baixa ou reabre uma parcela de financiamento e sincroniza automaticamente `loans.status`.

| Parâmetro | Tipo SQL | Obrigatório | Default | Descrição |
| --- | --- | --- | --- | --- |
| `p_installment_id` | `uuid` | Sim | — | ID da parcela. |
| `p_mark_paid` | `boolean` | Sim | — | `true` paga; `false` reabre. |
| `p_paid_on` | `date` | Não | `current_date` | Data efetiva do pagamento. |
| `p_paid_amount_cents` | `bigint` | Não | `NULL` | Valor pago (`>= 0`; usa `amount_cents` se nulo). |

- **Retorno:** `text` — novo `loans.status` (`'active'`, `'settled'` ou `'archived'`, preservando `'archived'`).
- **Regras:** trava a linha com `FOR UPDATE`; bloqueia alteração em parcelas `origin = 'preexisting'` ou `status = 'amortized'`.

```ts
const { data, error } = await supabase.rpc('toggle_loan_installment', {
  p_installment_id: '00000000-0000-4000-8000-000000000207',
  p_mark_paid: true,
  p_paid_on: '2026-12-15',
  p_paid_amount_cents: 85000,
});
// data: 'active'
```

---

### 5. `apply_loan_amortization`
*Origem:* `supabase/002_loans_and_balance_rpcs.sql`

Registra uma amortização extra em `loan_extra_payments` e aplica o efeito nas parcelas pendentes.

| Parâmetro | Tipo SQL | Obrigatório | Default | Descrição |
| --- | --- | --- | --- | --- |
| `p_loan_id` | `uuid` | Sim | — | ID do financiamento. |
| `p_amount_cents` | `bigint` | Sim | — | Valor amortizado (`> 0`). |
| `p_strategy` | `text` | Sim | — | `'reduce_term'` ou `'reduce_amount'`. |
| `p_installments_to_settle` | `integer` | Não | `0` | Quantidade de parcelas finais a abater (obrigatório em `reduce_term`). |
| `p_new_installment_cents` | `bigint` | Não | `NULL` | Novo valor das parcelas pendentes (obrigatório em `reduce_amount`). |
| `p_payment_date` | `date` | Não | `current_date` | Data da amortização. |
| `p_notes` | `text` | Não | `NULL` | Observações. |
| `p_payment_id` | `uuid` | Não | `NULL` | UUID gerado no client para idempotência. |

- **Retorno:** `uuid` — ID do registro em `loan_extra_payments`.
- **Regras:** trava o contrato (`FOR UPDATE`); em `'reduce_term'`, marca as últimas `N` parcelas pendentes como `'amortized'`; em `'reduce_amount'`, atualiza `amount_cents` nas pendentes e `loans.installment_amount_cents`; se não restarem pendentes, define `loans.status = 'settled'`.

```ts
const { data, error } = await supabase.rpc('apply_loan_amortization', {
  p_loan_id: '00000000-0000-4000-8000-000000000200',
  p_amount_cents: 120000, // R$ 1.200,00
  p_strategy: 'reduce_term',
  p_installments_to_settle: 2,
  p_new_installment_cents: null,
  p_payment_date: '2026-12-20',
  p_notes: 'Amortização de fim de ano',
  p_payment_id: '00000000-0000-4000-8000-000000000300',
});
// data: '00000000-0000-4000-8000-000000000300'
```

---

### 6. `update_card_purchase_details`
*Origem:* `supabase/002_loans_and_balance_rpcs.sql`

Atualiza descrição e categoria de uma compra no cartão mantendo `card_installments.category_id` sincronizado em todas as parcelas.

| Parâmetro | Tipo SQL | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `p_purchase_id` | `uuid` | Sim | ID da compra em `card_purchases`. |
| `p_description` | `text` | Sim | Nova descrição (1–80 chars). |
| `p_category_id` | `uuid` | Sim (aceita `null`) | Nova categoria (ou `null`). |

- **Retorno:** `void` (`null` no cliente JS).

```ts
const { error } = await supabase.rpc('update_card_purchase_details', {
  p_purchase_id: '00000000-0000-4000-8000-000000000099',
  p_description: 'Monitor ultrawide exemplo',
  p_category_id: '00000000-0000-4000-8000-000000000020',
});
```

---

## Tratamento de erros no cliente

Em [`../src/hooks/useFinanceData.ts`](../src/hooks/useFinanceData.ts), `translateDbError` mapeia códigos PostgreSQL para mensagens em PT-BR:
- `P0001`: exibe a mensagem da exceção (`RAISE EXCEPTION`) da RPC.
- `23505`: duplicidade (ex.: nome de cartão ou categoria já existente).
- `23514`: violação de regra `CHECK`.
- `23503`: referência inválida/removida.
- Erros de JWT expirado ou queda de rede são traduzidos em mensagens amigáveis.

Veja também: [Arquitetura](./arquitetura.md) e [Banco de dados](./banco-de-dados.md).
