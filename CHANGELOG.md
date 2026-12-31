# Changelog

Todas as alterações relevantes do **Folga** são documentadas neste arquivo.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Unreleased]

### Documentação
- Reescrito [`README.md`](./README.md) com 15 seções enxutas, badges gratuitos, árvore real de pastas e links relativos.
- Criada a documentação completa em [`docs/`](./docs/index.md): arquitetura (Mermaid), instalação, banco de dados (ERD + RLS + bloco SQL complementar de `GRANT`), API (9 RPCs do Supabase + rotas SPA), deploy na Vercel/PWA, ADRs, FAQ, solução de problemas e especificação de assets.
- Adicionados [`CONTRIBUTING.md`](./CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), [`LICENSE`](./LICENSE) (MIT), [`CHANGELOG.md`](./CHANGELOG.md) e templates em [`.github/`](./.github/).
- Comentado [`.env.example`](./.env.example) com instruções seguras de configuração.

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
