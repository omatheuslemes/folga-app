# Folga

Aplicativo PWA de controle financeiro pessoal **offline-first**, em português do Brasil, feito para registrar receitas, despesas, compras parceladas no cartão e financiamentos com integridade numérica em centavos inteiros — sem IA, sem Open Finance e sem ruído visual.

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-163300?style=flat-square)](./LICENSE)
[![React 19](https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.1-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8.4-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%7C%20Postgres%20%7C%20RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)

---

## Demonstração

Aplicação em produção: **[https://folgaone.vercel.app](https://folgaone.vercel.app)**

Capturas de tela (com dados fictícios) serão adicionadas em [`./docs/assets/`](./docs/assets/README.md):

| Tela | Arquivo esperado | O que mostra |
| --- | --- | --- |
| Visão Geral | `./docs/assets/visao-geral.png` | Saldo atual, previsão do mês, pendências e gastos por categoria |
| Extrato | `./docs/assets/extrato.png` | Lista unificada de lançamentos, faturas e financiamentos |
| Cartões & Financiamentos | `./docs/assets/cartoes-financiamentos.png` | Faturas do mês, parcelas e barra segmentada de quitação |
| Lançamento Rápido | `./docs/assets/lancamento-rapido.png` | Sheet modal com abas de saída, entrada e compra no cartão |
| Ajustes | `./docs/assets/ajustes.png` | Categorias personalizadas, preferências e exportação CSV |

---

## Funcionalidades principais

- **Visão Geral:** saldo atual real calculado no servidor (`get_cash_balance`), saldo previsto no mês atual (ou resultado líquido em outros meses), resumo de entradas/saídas, próximas contas pendentes com baixa rápida e gastos por categoria sem dupla contagem.
- **Extrato unificado:** lançamentos avulsos, faturas consolidadas de cartão, parcelas de financiamento e amortizações extras — com swipe/ações rápidas e filtros por tipo/pendência.
- **Cartões de crédito:** compras à vista ou parceladas (1x a 24x) com escolha do modo de entrada (valor total ou valor da parcela), resto da divisão alocado na 1ª parcela, blindagem visual para faturas pagas e mês inicial configurável (`current` ou `next`).
- **Financiamentos:** controle de contratos (1 a 480 parcelas) com separação entre parcelas pré-existentes (`preexisting`, que não descontam do saldo atual) e parcelas acompanhadas no app (`app`), barra segmentada de progresso e amortização extra (`reduce_term` ou `reduce_amount`).
- **Ajustes:** categorias personalizadas com ícone/cor (15 categorias padrão criadas automaticamente no cadastro), saldo inicial, preferência de mês inicial do cartão, tema e exportação CSV.
- **Exportação CSV segura:** compatível com Microsoft Excel PT-BR (separador `;`, UTF-8 BOM, vírgula decimal, proteção contra *CSV Formula Injection*) e marcação explícita de faturas pagas como `Não (evita dupla contagem)`.
- **PWA Offline-first e temas:** cache local persistido em IndexedDB por até 24h (leitura offline com banner discreto e bloqueio seguro de escrita sem conexão) e alternância entre temas claro, escuro e sistema.

---

## Tecnologias utilizadas

Versões declaradas em [`./package.json`](./package.json):

- **Interface:** React `^19.3.1`, React DOM `^19.3.1`, React Router `^7.18.8`, Radix UI (`@radix-ui/react-dialog` `^1.3.8`, `@radix-ui/react-tabs` `^1.2.8`), Lucide React `^1.97.0`, Tailwind CSS `^4.3.5` (`@tailwindcss/vite` `^4.3.5`), `clsx` `^2.1.1`, `tailwind-merge` `^3.7.3`.
- **Dados e offline-first:** Supabase JS `^2.121.0` (Auth, PostgREST com RLS e RPCs `SECURITY INVOKER`), TanStack Query `^5.109.0`, `@tanstack/react-query-persist-client` `^5.109.0`, `idb-keyval` `^6.3.0`.
- **Build, PWA e testes:** Vite `^8.4.6`, `@vitejs/plugin-react` `^6.4.0`, TypeScript `^7.1.2`, `vite-plugin-pwa` `^2.0.0`, Vitest `^5.1.2`.

---

## Pré-requisitos

- **Node.js** 20+ (recomendado LTS) e **npm**
- **Git**
- Uma conta gratuita no **[Supabase](https://supabase.com/)** (para Auth e banco PostgreSQL)

---

## Instalação e execução local

```bash
# 1. Clone o repositório
git clone https://github.com/omatheuslemes/folga-app.git
cd folga-app

# 2. Instale as dependências
npm install

# 3. Copie o arquivo de variáveis de ambiente
cp .env.example .env.local
```

4. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no arquivo `.env.local` (valores em **Project Settings → API** no painel do Supabase).
5. No **SQL Editor** do Supabase, execute os scripts em [`./supabase/`](./supabase/) **exatamente nesta ordem**:
   1. `supabase/001_initial_schema.sql`
   2. `supabase/002_loans_and_balance_rpcs.sql`
   3. `supabase/003_recurring_rpcs.sql` *(histórico)*
   4. `supabase/004_remove_recurring.sql` *(remove o módulo de recorrências)*
6. Caso seu projeto Supabase tenha privilégios restritos no schema `public` (erro `403`), execute também o bloco SQL complementar de `GRANT` documentado em [`./docs/instalacao.md`](./docs/instalacao.md#4-permissões-grant-obrigatórias-em-projetos-restritos).
7. Inicie o servidor local:

```bash
npm run dev
```

> **Windows PowerShell:** se o comando `npm` falhar por política de execução de scripts, use `npm.cmd` (ex.: `npm.cmd install`, `npm.cmd run dev`). Veja detalhes em [`./docs/instalacao.md`](./docs/instalacao.md#notas-para-windows-powershell).

**Scripts disponíveis (`package.json`):**

| Comando | Ação |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run typecheck` | Verifica tipos TypeScript (`tsc --noEmit`) |
| `npm test` | Executa a suíte de testes unitários (`vitest run`) |
| `npm run build` | Gera o build de produção com PWA/service worker |
| `npm run preview` | Serve localmente o build gerado em `dist/` |

---

## Variáveis de ambiente

Modelo completo comentado em [`./.env.example`](./.env.example):

| Nome | Descrição | Obrigatória? | Exemplo |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | URL HTTP(S) do seu projeto Supabase | Sim | `https://seu-projeto.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Chave pública `anon` do projeto Supabase (nunca use `service_role`) | Sim | `eyJhbGciOi...exemplo` |

Se alguma variável estiver ausente ou inválida, o app exibe automaticamente a tela guiada `EnvSetupScreen`.

---

## Exemplos de uso

1. **Primeiro acesso e saldo inicial:** entre em `/auth`, crie sua conta (ou acesse uma existente) e configure o saldo inicial e a data de corte em **Ajustes → Preferências** (`/ajustes?tab=preferencias`).
2. **Registrar lançamento ou compra no cartão:** clique em **Novo lançamento** (desktop) ou no botão `+` (mobile), escolha **Saída**, **Entrada** ou **Cartão** e informe valor, categoria e parcelas.
3. **Dar baixa em 1 toque:** na **Visão Geral** (`/`) ou no **Extrato** (`/extrato`), marque contas pendentes, faturas abertas ou parcelas de financiamento como pagas.
4. **Amortizar financiamento:** em **Cartões & Financiamentos → Financiamentos** (`/cartoes?tab=financiamentos`), registre uma amortização escolhendo reduzir o prazo (`reduce_term`) ou o valor das próximas parcelas (`reduce_amount`).
5. **Exportar planilha CSV:** em **Ajustes → Preferências**, exporte o mês atual ou o histórico completo pronto para abrir no Excel PT-BR.

---

## Estrutura de pastas

```text
folga-app/
├── .github/                  # Templates de issue e pull request
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   └── feature_request.md
│   └── pull_request_template.md
├── docs/                     # Documentação completa em Markdown (+ Mermaid)
│   └── assets/               # Prints/capturas de tela esperados
├── public/
│   └── icons/                # Ícones SVG/PNG e apple-touch-icon do PWA
├── src/
│   ├── components/
│   │   ├── cards/            # Formulário de cartão e edição de compra
│   │   ├── layout/           # AppShell, BrandMark, EnvSetupScreen, ErrorBoundary, QuickAddSheet
│   │   ├── loans/            # Criação, detalhes e amortização de financiamentos
│   │   ├── settings/         # Seção de categorias
│   │   ├── statement/        # Detalhe de fatura, edição, swipe (+ __tests__/)
│   │   └── ui/               # Primitivos (Badge, Button, Card, Dialog, Input, SegmentedBar, ThemeToggle, Toast)
│   ├── hooks/                # useFinanceData (queries/mutations/RPCs) e useBodyScrollLock
│   ├── lib/                  # Regras puras (balances, dates, money, overview, loans, csv, env, query-client...) + __tests__/
│   ├── pages/                # AuthPage, OverviewPage, StatementPage, CardsLoansPage, SettingsPage
│   ├── providers/            # AuthProvider e ThemeProvider
│   ├── types/                # Tipos TypeScript do schema Supabase (database.ts)
│   ├── App.tsx               # Roteamento SPA e guarda de autenticação
│   ├── index.css             # Tokens e estilos Tailwind v4
│   └── main.tsx              # Bootstrap com PersistQueryClientProvider (IndexedDB)
├── supabase/
│   ├── 001_initial_schema.sql        # Schema base histórico, índices, triggers, RLS, seed e RPCs iniciais
│   ├── 002_loans_and_balance_rpcs.sql # RPCs de saldo real, financiamentos e edição de compra
│   ├── 003_recurring_rpcs.sql        # Migration histórica de recorrências (mantida para rastreabilidade)
│   └── 004_remove_recurring.sql      # Remoção completa do módulo de recorrências e recriação de RLS
├── .env.example              # Modelo seguro de variáveis de ambiente
├── index.html                # HTML base, metadados PWA e script anti-FOUC de tema
├── package.json              # Dependências e scripts npm
├── tsconfig.json             # Configuração estrita do TypeScript
├── vercel.json               # Fallback SPA para rotas diretas na Vercel
└── vite.config.ts            # Vite 8, Tailwind v4, vite-plugin-pwa e code splitting
```

---

## Rotas e RPCs

O Folga **não possui backend REST próprio**: o frontend acessa o PostgreSQL diretamente via `@supabase/supabase-js` (PostgREST protegido por RLS) e 6 funções RPC `SECURITY INVOKER`.

**Rotas do frontend (SPA):**

| Rota | Acesso | Descrição |
| --- | --- | --- |
| `/auth` | Pública | Login e cadastro por e-mail/senha |
| `/` | Protegida | Visão Geral (saldo, previsão, pendências e categorias) |
| `/extrato` | Protegida | Extrato mensal unificado |
| `/cartoes` | Protegida | Cartões e Financiamentos (`?tab=financiamentos`) |
| `/ajustes` | Protegida | Categorias (aba padrão) e preferências (`?tab=preferencias`) |
| `/fixas` | Protegida | Redireciona para `/ajustes` (compatibilidade com links antigos) |

**Resumo das RPCs do Supabase:** `create_card_purchase`, `get_cash_balance`, `create_loan`, `toggle_loan_installment`, `apply_loan_amortization` e `update_card_purchase_details`.

Contratos completos, parâmetros, idempotência e exemplos de chamada em [`./docs/api.md`](./docs/api.md).

---

## Deploy

O Folga está publicado na Vercel em **[https://folgaone.vercel.app](https://folgaone.vercel.app)** usando o plano gratuito:

1. Importe o repositório na **Vercel** (preset **Vite**).
2. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de ambiente do projeto.
3. O arquivo [`./vercel.json`](./vercel.json) já realiza o rewrite SPA `/(.*)` → `/index.html`.
4. No **Supabase Auth**, configure `Site URL` e `Redirect URLs` com seu domínio de produção (e desative cadastros públicos se for uso privado).

Passo a passo completo e instalação PWA (iPhone/Android) em [`./docs/deploy.md`](./docs/deploy.md).

---

## Documentação completa

- [`./docs/index.md`](./docs/index.md) — Índice navegável da documentação
- [`./docs/arquitetura.md`](./docs/arquitetura.md) — Arquitetura offline-first, regras financeiras e diagrama Mermaid
- [`./docs/instalacao.md`](./docs/instalacao.md) — Guia detalhado de instalação, Supabase, `GRANT`s e PowerShell
- [`./docs/banco-de-dados.md`](./docs/banco-de-dados.md) — Tabelas, triggers, RLS, `GRANT`s e diagrama ERD
- [`./docs/api.md`](./docs/api.md) — Contrato das 6 RPCs do Supabase e rotas SPA
- [`./docs/deploy.md`](./docs/deploy.md) — Deploy na Vercel, Supabase Auth e instalação PWA
- [`./docs/decisoes.md`](./docs/decisoes.md) — ADRs das principais decisões técnicas
- [`./docs/faq.md`](./docs/faq.md) — Perguntas frequentes
- [`./docs/solucao-de-problemas.md`](./docs/solucao-de-problemas.md) — Diagnóstico de erros comuns (`403`, PWA, PowerShell, `.env.local`)
- [`./CHANGELOG.md`](./CHANGELOG.md) — Histórico de alterações

---

## Como contribuir

Contribuições são bem-vindas! Antes de abrir um Pull Request, leia [`./CONTRIBUTING.md`](./CONTRIBUTING.md) e siga o [`./CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). O fluxo resumido exige `npm run typecheck`, `npm test` e `npm run build` passando sem erros.

---

## Licença

Distribuído sob a licença **MIT**. Consulte [`./LICENSE`](./LICENSE) para mais detalhes.

---

## Autor e contato

**Matheus de Oliveira Lemes**

- E-mail: [omatheuslemes2@gmail.com](mailto:omatheuslemes2@gmail.com)
- GitHub: [github.com/omatheuslemes](https://github.com/omatheuslemes)
- LinkedIn: [linkedin.com/in/omatheuslemes](https://www.linkedin.com/in/omatheuslemes)
- Portfólio: [omatheuslemes.vercel.app](https://omatheuslemes.vercel.app)
