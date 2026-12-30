# Folga

Aplicativo PWA de controle financeiro pessoal offline-first, construído em PT-BR com foco em simplicidade, clareza e integridade numérica.

## Principais recursos

- **Visão Geral:** saldo atual real, saldo previsto do mês (ou resultado previsto em outros meses), resumo de entradas vs. saídas, próximas contas pendentes com baixa em 1 toque e gastos por categoria sem dupla contagem.
- **Extrato:** lista unificada com lançamentos avulsos, contas fixas, faturas consolidadas de cartão, parcelas de financiamento e amortizações extras.
- **Cartões & Financiamentos:** compras parceladas com prévia matemática (resto na 1ª parcela), blindagem para faturas pagas, acompanhamento de financiamentos com barra segmentada e amortização extra (redução de prazo ou de parcela).
- **Fixas & Categorias:** CRUD de contas fixas com edição *"só este mês"* ou *"este e os próximos"* (split atômico preservando histórico pago), categorias personalizadas com cor e ícone, preferência de mês padrão do cartão, saldo inicial e tema (claro/escuro/sistema).
- **Exportação CSV segura:** compatível com Microsoft Excel PT-BR (separador `;`, UTF-8 BOM e proteção contra CSV Formula Injection).
- **PWA Offline-first:** cache persistente local via TanStack Query + IndexedDB e indicador discreto quando offline.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 + Radix UI (`Dialog`, `Tabs`) + Lucide Icons
- TanStack Query v5 com persistência em IndexedDB (`idb-keyval`)
- Supabase (Auth, PostgreSQL com RLS estrito e RPCs `SECURITY INVOKER`)
- Vitest + `vite-plugin-pwa`

## Setup local

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Copie `.env.example` para `.env.local` e preencha:
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-anon-key
   ```

3. **Execute os scripts SQL no Supabase** (SQL Editor), **nesta ordem exata**:
   1. `supabase/001_initial_schema.sql`
   2. `supabase/002_loans_and_balance_rpcs.sql`
   3. `supabase/003_recurring_rpcs.sql`

4. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

## Scripts disponíveis

- `npm run dev` — servidor local Vite
- `npm run typecheck` — verificação de tipos TypeScript (`tsc --noEmit`)
- `npm test` — testes unitários com Vitest (`vitest run`)
- `npm run build` — build de produção com PWA/service worker
- `npm run preview` — pré-visualização local do build

## Deploy na Vercel

1. Conecte o repositório na Vercel (preset **Vite**).
2. Configure as variáveis de ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. O arquivo `vercel.json` já inclui o fallback SPA para todas as rotas.

## Princípios de engenharia

- Valores monetários sempre em **centavos inteiros** (`bigint` no banco, `number` inteiro no client).
- Datas financeiras sempre em strings locais `'YYYY-MM-DD'` / `'YYYY-MM-01'` (sem `new Date("YYYY-MM-DD")`).
- Zero IA, zero Open Finance, zero dados mockados.
