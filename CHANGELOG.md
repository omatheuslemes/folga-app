# Changelog

Todas as alterações relevantes do **Folga** são documentadas neste arquivo.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.1.0]

### Removido
- **Módulo de Contas Fixas / Recorrências:** removido completamente do banco via nova migration incremental `supabase/004_remove_recurring.sql` (drop das RPCs `ensure_month_entries`, `update_recurring_rule_scope` e `stop_recurring_rule`, das colunas `transactions.recurring_rule_id` e `transactions.is_override`, do índice parcial `uq_transactions_recurring_month` e da tabela `public.recurring_rules`). As policies RLS `transactions_insert` e `transactions_update` foram explicitamente recriadas limpas na migration `004`. O schema ativo passa a ter **10 tabelas** e **6 RPCs**.
- **Frontend sem recorrências:** removidos `RecurringRulesSection.tsx`, `RecurringSettingsPage.tsx`, hooks e chaves de query de recorrências, a chamada a `ensure_month_entries` em `useMonthStatement` (leitura mensal 100% passiva), badges `"Fixa"` / `"Ajustada"` e UI de escopo em `EditTransactionSheet`.

### Alterado
- **Navegação e rota `/ajustes`:** a 4ª aba do menu desktop/mobile foi renomeada de **"Fixas"** para **"Ajustes"** (`SettingsPage.tsx`, ícone `SlidersHorizontal`), mantendo apenas **Categorias** (padrão) e **Preferências**. A rota `/fixas` redireciona automaticamente para `/ajustes`.
- **Exclusão por swipe liberada:** todas as linhas de `transactions` no Extrato agora suportam `SwipeableRow` e botão de exclusão no desktop (faturas de cartão, parcelas de financiamento e amortizações continuam sem swipe).
- **Documentação atualizada:** `README.md`, `docs/` e `CHANGELOG.md` atualizados para refletir **10 tabelas**, **6 RPCs**, rota `/ajustes`, 4 migrations (`001`→`004`) e ADR-04 marcada como superada.

### Adicionado
- **Drill-down e filtro de categorias:** detalhamento por categoria na Visão Geral (`CategoryDetailSheet`) com reconciliação em centavos nas 4 fontes de despesa.
- **Edição de financiamentos:** modal `EditLoanSheet` para atualização de dados do contrato.

## [0.1.0]

Versão inicial verificada em [`package.json`](./package.json) (`folga-app@0.1.0`).

### Adicionado
- **Aplicação PWA offline-first** com React 19, TypeScript, Vite 8, Tailwind CSS v4, `vite-plugin-pwa` (Workbox `autoUpdate`) e cache persistente via TanStack Query v5 + IndexedDB (`idb-keyval`, TTL 24h).
- **Autenticação e temas:** login/cadastro via Supabase Auth (`AuthPage`), guarda de rotas e `EnvSetupScreen` quando variáveis não estão configuradas; temas claro, escuro e sistema com script anti-FOUC no `index.html`.
- **Visão Geral (`/`):** saldo atual calculado no servidor (`get_cash_balance`), saldo previsto (mês atual) ou resultado previsto (outros meses), resumo de entradas/saídas, próximas contas pendentes e gastos por categoria sem dupla contagem.
- **Extrato (`/extrato`):** lista unificada de lançamentos, contas fixas, faturas consolidadas, parcelas de financiamento e amortizações extras, com ações rápidas e swipe.
- **Cartões & Financiamentos (`/cartoes`):** cadastro de cartões sem fechamento/vencimento fixo, compras parceladas (1x–24x, resto na 1ª parcela), blindagem de faturas pagas, edição sincronizada de compras, financiamentos (1–480 parcelas) com separação `preexisting` vs. `app`, barra segmentada e amortização (`reduce_term` / `reduce_amount`).
- **Fixas & Categorias (`/fixas`):** CRUD de contas fixas com edição *"só este mês"* ou *"este e os próximos"* (split atômico preservando histórico pago), categorias personalizadas (15 categorias padrão no seed automático), preferência de mês inicial do cartão e saldo inicial.
- **Exportação CSV segura:** compatível com Excel PT-BR (`;`, UTF-8 BOM, vírgula decimal, paginação e proteção contra CSV Formula Injection).
- **Banco de dados Supabase (`supabase/`):** 3 scripts SQL idempotentes (`001_initial_schema.sql`, `002_loans_and_balance_rpcs.sql`, `003_recurring_rpcs.sql`), 11 tabelas com RLS estrito, triggers `updated_at` e 9 RPCs `SECURITY INVOKER`.
- **Testes unitários:** suíte Vitest cobrindo `balances`, `csv`, `dates`, `loans`, `money`, `overview` e `EditTransactionSheet` (7 arquivos, 39 testes).
- **Deploy na Vercel:** rewrite SPA configurado em `vercel.json` e publicação em `https://folgaone.vercel.app`.
