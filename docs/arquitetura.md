# Arquitetura e Regras Financeiras

O Folga adota uma arquitetura **JAMstack / BaaS enxuta**: não há servidor backend REST próprio. O navegador executa um **PWA React 19** que lê e grava diretamente no **PostgreSQL do Supabase** via `@supabase/supabase-js` (PostgREST protegido por Row Level Security + 9 funções RPC atômicas `SECURITY INVOKER`).

---

## Diagrama de arquitetura e fluxo de dados

```mermaid
flowchart TB
    subgraph Device["Dispositivo do usuário (PWA)"]
        UI["Páginas e componentes React 19\n(Overview, Statement, CardsLoans, RecurringSettings)"]
        Hooks["Hooks de dados\n(src/hooks/useFinanceData.ts)"]
        Pure["Regras financeiras puras\n(balances, dates, money, overview, loans, csv)"]
        RQ["TanStack Query v5\n(networkMode: offlineFirst)"]
        IDB[("IndexedDB\nidb-keyval: 'folga:react-query-v1'\nTTL 24h")]
        SW["Service Worker (Workbox)\nregisterType: autoUpdate\nnavigateFallback: /index.html"]
        LS["localStorage\n'folga:theme' (anti-FOUC)"]
    end

    subgraph Cloud["Supabase (BaaS gratuito)"]
        Auth["Supabase Auth\n(e-mail e senha)"]
        PG["PostgREST API\n(CRUD sob RLS)"]
        RPC["9 RPCs PostgreSQL\n(SECURITY INVOKER)"]
        DB[("PostgreSQL 15+\n11 tabelas + RLS estrito")]
    end

    UI --> Hooks
    UI --> Pure
    UI --> LS
    Hooks --> RQ
    RQ <-->|"persist / restore"| IDB
    SW -.->|"pré-cache assets"| UI
    Hooks -->|"sessão JWT"| Auth
    RQ -->|"leitura/escrita"| PG
    RQ -->|"operações atômicas"| RPC
    PG --> DB
    RPC --> DB
```

---

## Camadas da aplicação

### 1. Entrada, configuração e guarda de ambiente
- [`src/main.tsx`](../src/main.tsx) inicializa `PersistQueryClientProvider`, `AuthProvider`, `ThemeProvider` e `ToastProvider`.
- [`src/lib/env.ts`](../src/lib/env.ts) valida `VITE_SUPABASE_URL` (precisa ser URL `http://` ou `https://`) e `VITE_SUPABASE_ANON_KEY`. Se alguma faltar, [`src/App.tsx`](../src/App.tsx) exibe `EnvSetupScreen` em vez de quebrar a tela.
- `ErrorBoundary` captura erros de renderização inesperados sem expor segredos.

### 2. PWA e estratégia Offline-first
Configurada em [`vite.config.ts`](../vite.config.ts) e [`src/lib/query-client.ts`](../src/lib/query-client.ts):

- **Service Worker (`vite-plugin-pwa`):**
  - `registerType: 'autoUpdate'` atualiza o app em segundo plano.
  - Pré-cache de assets estáticos (`**/*.{js,css,html,svg,png,ico,woff2}`).
  - `navigateFallback: '/index.html'` garante que rotas SPA (`/extrato`, `/cartoes`, `/fixas`) abram mesmo sem rede.
  - Manifesto PT-BR com `display: 'standalone'`, `theme_color: '#163300'` (modo escuro `#0D110E`) e `background_color: '#F4F6F4'`.
- **Cache de dados (TanStack Query + IndexedDB):**
  - Queries usam `networkMode: 'offlineFirst'`, `staleTime: 5 min` e `gcTime` / `PERSIST_MAX_AGE` de **24 horas**.
  - Persistência via `idb-keyval` na chave `'folga:react-query-v1'`, com tratamento silencioso para navegação anônima/restrita.
- **Proteção de escrita offline:**
  - Mutações usam `networkMode: 'always'` e `retry: false`.
  - No `onMutate`, se `!navigator.onLine`, a operação é bloqueada com a mensagem: *"Sem conexão. Conecte-se à internet para salvar esta alteração."*
  - O `AppShell` exibe um aviso discreto no topo enquanto o aparelho estiver offline.

> [!NOTE]
> A materialização automática de contas fixas (`ensure_month_entries`) é executada em `useMonthStatement` somente quando online, com fallback silencioso se houver falha transitória de rede.

### 3. Autenticação e tema
- **`AuthProvider` ([`src/providers/AuthProvider.tsx`](../src/providers/AuthProvider.tsx)):** gerencia sessão Supabase (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`), traduz mensagens de erro para PT-BR (incluindo `signup is disabled`) e limpa `queryClient.clear()` ao sair.
- **`ThemeProvider` ([`src/providers/ThemeProvider.tsx`](../src/providers/ThemeProvider.tsx)) + [`index.html`](../index.html):** suporta `light`, `dark` e `system`. Um script inline no `<head>` aplica a classe `.dark` e o `meta[name="theme-color"]` antes do primeiro paint (evita flash branco). A preferência é persistida em `localStorage` (`'folga:theme'`) e sincronizada em `user_settings.theme`.

### 4. Code splitting de produção
Em [`vite.config.ts`](../vite.config.ts), o build (Vite 8 / `rolldownOptions`) separa dependências em quatro chunks nomeados para melhor cache entre deploys:
- `vendor-react` (`react`, `react-dom`, `react-router`, `react-router-dom`, `scheduler`)
- `vendor-supabase` (`@supabase/*`)
- `vendor-query` (`@tanstack/*`, `idb-keyval`)
- `vendor-ui` (`@radix-ui/*`, `lucide-react`)

---

## Regras financeiras críticas

A lógica financeira pura fica isolada em [`src/lib/`](../src/lib/) (coberta por testes unitários com Vitest) e espelhada no banco PostgreSQL:

### 1. Centavos inteiros (`bigint` / `number` inteiro)
- Nenhum valor monetário é salvo ou somado como ponto flutuante (`float`/`numeric` decimal).
- No banco, todas as colunas `*_cents` são `bigint`.
- No frontend ([`src/lib/money.ts`](../src/lib/money.ts)), `parseBRLToCents` e `parseSignedBRLToCents` manipulam strings diretamente, `formatBRL` usa divisão inteira e `splitInstallments` joga **o resto da divisão sempre na 1ª parcela** — espelhando exatamente a RPC `create_card_purchase`.

### 2. Datas locais puras (sem `new Date("YYYY-MM-DD")`)
- Datas financeiras são strings `'YYYY-MM-DD'`.
- Competências mensais são sempre o **dia 01** (`'YYYY-MM-01'`), garantido por constraints `CHECK (EXTRACT(DAY FROM ...) = 1)` no PostgreSQL.
- [`src/lib/dates.ts`](../src/lib/dates.ts) faz parse, deslocamento (`shiftMonth`), clamp de dias (`dateFromMonthAndDay`) e formatação (`formatShortDate`, `formatMonthLabel`, `formatMonthShortCode`) apenas com regex e aritmética inteira — eliminando bugs de fuso horário UTC.

### 3. Separação fatura vs. parcelas (sem dupla contagem)
- `card_installments` alimenta o **detalhamento por categoria** (`computeCategoryBreakdown`) e o **valor consolidado da fatura aberta**.
- `card_bill_payments` representa o **pagamento efetivo no caixa** (snapshot `paid_amount_cents` preservado mesmo que a fatura já esteja paga).
- Em `computeMonthSummary` ([`src/lib/balances.ts`](../src/lib/balances.ts)):
  - Fatura **paga** soma `paidAmountCents` em `expensePaidCents`.
  - Fatura **aberta** soma `totalCents` em `expensePendingCents`.
  - `computeCategoryBreakdown` ([`src/lib/overview.ts`](../src/lib/overview.ts)) **nunca** recebe `card_bill_payments`.
- No CSV ([`src/lib/csv.ts`](../src/lib/csv.ts)), linhas de pagamento de fatura recebem explicitamente `Entra nos gastos? = "Não (evita dupla contagem)"`.

### 4. Saldo atual no servidor e projeção honesta
- O saldo acumulado real é calculado pela RPC [`get_cash_balance()`](./api.md#3-get_cash_balance) diretamente no PostgreSQL, eliminando o risco de truncamento no limite padrão de 1.000 linhas do PostgREST.
- Fórmula: `opening_balance_cents + entradas pagas - saídas pagas - faturas pagas - parcelas de financiamento pagas (origin = 'app') - amortizações extras`, considerando somente registros com data `>= balance_start_date`.
- Em `computeProjectedMonthMetrics`:
  - **No mês atual:** exibe `Saldo previsto` (`saldo atual + entradas pendentes - saídas pendentes`).
  - **Em outros meses:** exibe `Resultado previsto do mês` (`entradas - saídas` daquele mês), deixando claro que não acumula meses intermediários.

### 5. Financiamentos sem distorção de histórico
- Parcelas anteriores ao uso do app são criadas com `origin = 'preexisting'` e `status = 'paid'`. Elas contam no progresso visual do contrato, mas **não** entram em `get_cash_balance`, `computeMonthSummary`, `computeCategoryBreakdown` nem na exportação CSV.
- Parcelas abatidas por redução de prazo recebem `status = 'amortized'` e saem das pendências e das despesas futuras.

### 6. Exportação CSV segura para Excel PT-BR
[`src/lib/csv.ts`](../src/lib/csv.ts) exporta com paginação automática (`PAGE_SIZE = 1000`, `MAX_PAGES = 50`):
- Separador `;`, quebra de linha `\r\n`, prefixo UTF-8 BOM (`\uFEFF`) e vírgula decimal sem separador de milhar.
- Proteção contra **CSV Formula Injection**: células de texto iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r` são prefixadas com `'`.

---

## Veja também
- [Banco de dados e RLS](./banco-de-dados.md)
- [API: RPCs do Supabase e Rotas SPA](./api.md)
- [Decisões de arquitetura (ADRs)](./decisoes.md)
