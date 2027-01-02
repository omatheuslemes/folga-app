# Decisões de Arquitetura (ADRs)

Registro conciso das principais decisões técnicas tomadas no **Folga**, preservando o contexto e as consequências de cada escolha.

---

## ADR-01: Valores monetários em centavos inteiros (`bigint`)
- **Contexto:** Operações em ponto flutuante (`0.1 + 0.2`) geram erros de arredondamento inaceitáveis em finanças pessoais.
- **Decisão:** Armazenar todos os valores monetários como `bigint` em centavos no PostgreSQL (`*_cents`) e manipulá-los como inteiros no TypeScript (`src/lib/money.ts`). Em compras parceladas, **o resto da divisão vai sempre para a 1ª parcela** (na RPC `create_card_purchase` e em `splitInstallments`).
- **Consequências:** Zero erros de centavos; parsing/formatação PT-BR feitos via manipulação de string.

---

## ADR-02: Datas financeiras puras sem `new Date("YYYY-MM-DD")`
- **Contexto:** `new Date("2026-12-01")` interpreta a string como UTC, deslocando a data para o dia anterior em fusos negativos como o Brasil (`UTC-3` / `UTC-4`).
- **Decisão:** Representar datas financeiras como strings locais `'YYYY-MM-DD'` e competências mensais sempre no dia `01` (`'YYYY-MM-01'`), reforçado por `CHECK (EXTRACT(DAY FROM ...) = 1)` no banco. A aritmética de datas em `src/lib/dates.ts` usa apenas regex e inteiros.
- **Consequências:** Nenhuma divergência entre aparelho e servidor por fuso horário.

---

## ADR-03: Cartões sem datas fixas de fechamento e vencimento
- **Contexto:** Regras de "melhor dia de compra" variam por bandeira, feriados e banco, gerando fricção e erros silenciosos quando automatizadas.
- **Decisão:** A tabela `cards` não armazena dia de fechamento nem vencimento. Ao registrar uma compra no cartão, o usuário escolhe explicitamente o **mês da 1ª fatura**, com pré-seleção configurável em `user_settings.default_card_start_mode` (`'current'` ou `'next'`).
- **Consequências:** Cadastro mais simples e zero lançamentos caindo no mês errado por heurística incorreta.

---

## ADR-04: Recorrências como molde + materialização idempotente + *split* *(Superada na v1.1.0)*
- **Contexto:** Na v0.1.0, o app mantinha regras recorrentes em `recurring_rules` materializadas sob demanda via `ensure_month_entries`, com *split* atômico para edições futuras.
- **Decisão atual (v1.1.0):** **Superada.** O módulo de Contas Fixas / Recorrências foi removido completamente via migration `supabase/004_remove_recurring.sql` (drop das RPCs `ensure_month_entries`, `update_recurring_rule_scope` e `stop_recurring_rule`, das colunas `transactions.recurring_rule_id` e `transactions.is_override`, e da tabela `recurring_rules`).
- **Consequências:** Modelo mais simples (10 tabelas e 6 RPCs), leitura mensal 100% passiva e mais rápida, menor fricção cognitiva e exclusão por *swipe* liberada para todos os lançamentos em `transactions`.

---

## ADR-05: Separação entre parcelas (`card_installments`) e fatura paga (`card_bill_payments`)
- **Contexto:** Somar compras/parcelas do cartão junto com o pagamento da fatura causaria dupla contagem de despesas.
- **Decisão:**
  - `card_installments` alimenta a soma por **categoria** (`computeCategoryBreakdown`) e o total da fatura aberta.
  - `card_bill_payments` registra o **snapshot do pagamento efetivo no caixa** (`paid_amount_cents`).
  - No CSV, o pagamento da fatura recebe `Entra nos gastos? = "Não (evita dupla contagem)"`.
- **Consequências:** Relatórios por categoria e fluxo de caixa permanecem consistentes mesmo após quitação da fatura.

---

## ADR-06: Saldo acumulado no servidor (`get_cash_balance`) e financiamentos `preexisting`
- **Contexto:** Calcular saldo somando todas as transações no frontend esbarra no limite padrão de 1.000 linhas do PostgREST. Além disso, cadastrar um financiamento já em andamento não pode descontar retroativamente parcelas pagas antes do uso do app.
- **Decisão:**
  - Delegar a soma acumulada para a RPC `get_cash_balance()` no PostgreSQL.
  - Marcar parcelas anteriores ao uso do app com `origin = 'preexisting'` (`status = 'paid'`), excluindo-as do saldo, dos resumos mensais e do CSV.
- **Consequências:** Saldo sempre exato independentemente do volume de registros e barra de progresso fiel em financiamentos antigos.

---

## ADR-07: Offline-first de leitura com bloqueio explícito de escrita offline
- **Contexto:** Uma fila complexa de sincronização bidirecional offline (*CRDT / conflict resolution*) introduz alto risco de duplicidade ou divergência em saldos financeiros.
- **Decisão:** Persistir queries do TanStack Query no IndexedDB (`idb-keyval`, chave `'folga:react-query-v1'`, TTL 24h) com `networkMode: 'offlineFirst'` para leitura instantânea sem rede, mas configurar mutações com `networkMode: 'always'` e bloqueio claro quando `!navigator.onLine` (além de UUIDs de idempotência nas RPCs de criação).
- **Consequências:** Experiência confiável sem internet para consulta e zero corrupção de dados por conflitos de merge.

---

## Veja também
- [Arquitetura](./arquitetura.md)
- [Banco de dados e RLS](./banco-de-dados.md)
- [API: RPCs do Supabase e Rotas SPA](./api.md)
