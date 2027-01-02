# Instalação e Execução Local

Este guia detalha como configurar o ambiente local do **Folga** do zero usando apenas ferramentas gratuitas e open source.

---

## 1. Pré-requisitos

- **Node.js** 20+ (LTS recomendado) e **npm**
- **Git**
- Navegador moderno (Chrome, Edge, Firefox ou Safari)
- Conta gratuita no **[Supabase](https://supabase.com/)**

Verifique suas versões locais:

```bash
node -v
npm -v
```

---

## 2. Clonar o repositório e instalar dependências

```bash
git clone https://github.com/omatheuslemes/folga-app.git
cd folga-app
npm install
```

---

## 3. Criar o projeto no Supabase e executar os SQLs

1. Acesse o painel do Supabase e clique em **New project**.
2. Escolha nome, região mais próxima (ex.: `South America (São Paulo)`) e uma senha forte para o banco.
3. Aguarde a inicialização do projeto e abra **SQL Editor** no menu lateral.
4. Copie e execute os 4 arquivos de [`../supabase/`](../supabase/) **nesta ordem exata** (cada arquivo é idempotente e pode ser reexecutado com segurança se necessário):
   1. `supabase/001_initial_schema.sql` — cria extensão `pgcrypto`, schema base histórico, índices, triggers `updated_at`, RLS, seed automático (`on_auth_user_created`) e RPCs iniciais (`create_card_purchase` e a antiga função de recorrência).
   2. `supabase/002_loans_and_balance_rpcs.sql` — cria as RPCs `get_cash_balance`, `create_loan`, `toggle_loan_installment`, `apply_loan_amortization` e `update_card_purchase_details`.
   3. `supabase/003_recurring_rpcs.sql` — script histórico de recorrências (mantido para rastreabilidade).
   4. `supabase/004_remove_recurring.sql` — remove o módulo de recorrências, recria as policies RLS de `transactions` limpas e deixa o banco com **10 tabelas** e **6 RPCs**.

---

## 4. Permissões `GRANT` obrigatórias em projetos restritos

Projetos Supabase com privilégios restritos no schema `public` retornam **`403 (Forbidden)`** nas chamadas PostgREST quando não há `GRANT` explícito para a role `authenticated` — mesmo com as políticas RLS criadas corretamente.

> [!IMPORTANT]
> Após rodar os scripts `001`–`004`, execute este bloco SQL complementar no **SQL Editor** do Supabase para garantir as permissões mínimas necessárias sem alterar os arquivos `.sql` originais:

```sql
GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_settings,
  public.categories,
  public.cards,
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

> [!NOTE]
> As 6 funções RPC ativas já incluem `REVOKE ALL ... FROM PUBLIC, anon;` e `GRANT EXECUTE ... TO authenticated;` nos próprios scripts `001`–`002`.

---

## 5. Configurar variáveis de ambiente (`.env.local`)

1. No painel do Supabase, acesse **Project Settings → API** (ou **API Keys**).
2. Copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY` (nunca use a chave `service_role` no frontend!)
3. Crie o arquivo `.env.local` na raiz do projeto a partir de [`../.env.example`](../.env.example):

```bash
cp .env.example .env.local
```

No PowerShell do Windows, você também pode usar:

```powershell
Copy-Item .env.example .env.local
```

4. Preencha `.env.local` com seus valores reais (o `.gitignore` já impede o envio desse arquivo para o Git):

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
```

Se as variáveis estiverem ausentes ou inválidas, o Folga exibirá automaticamente a tela `EnvSetupScreen` indicando exatamente qual variável precisa ser corrigida.

---

## 6. Executar e validar localmente

Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

Abra a URL exibida no terminal (por padrão `http://localhost:5173`).

### Comandos de verificação

```bash
npm run typecheck   # Verifica tipos TypeScript (tsc --noEmit)
npm test            # Executa os testes unitários (vitest run)
npm run build       # Gera o build de produção + Service Worker em dist/
npm run preview     # Serve localmente o build de produção
```

---

## Notas para Windows PowerShell

Em instalações do Windows onde a política de execução (`ExecutionPolicy`) bloqueia scripts `.ps1`, rodar `npm run dev` no PowerShell pode retornar erro de *unauthorized access* em `npm.ps1`.

**Solução imediata (sem alterar políticas do sistema):** substitua `npm` por `npm.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Mais detalhes em [Solução de problemas](./solucao-de-problemas.md#powershell-bloqueando-npm).

---

## Próximos passos
- [Banco de dados e RLS](./banco-de-dados.md)
- [API: RPCs do Supabase e Rotas SPA](./api.md)
- [Deploy na Vercel e instalação PWA](./deploy.md)
