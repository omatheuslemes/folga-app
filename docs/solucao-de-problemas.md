# Solução de Problemas

Guia rápido para diagnosticar e corrigir os erros mais comuns ao rodar, configurar ou publicar o **Folga**.

---

## Erro `403 (Forbidden)` ou `permission denied` no Supabase

**Causa mais comum:** projetos Supabase com privilégios restritos no schema `public` bloqueiam acesso às tabelas pela role `authenticated` quando não há `GRANT` explícito — mesmo com as políticas RLS ativas.

**Solução:**
1. Confirme que você executou os scripts `001`, `002` e `003` na ordem exata.
2. No **SQL Editor** do Supabase, execute este bloco complementar:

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

3. Verifique também se `VITE_SUPABASE_ANON_KEY` contém a chave **`anon` pública** do projeto correto (não use a chave `service_role` e não deixe espaços ou aspas sobrando).

---

## Tela `EnvSetupScreen` ("Configuração pendente")

O app mostra essa tela quando `VITE_SUPABASE_URL` não é uma URL `http://` ou `https://` válida ou quando `VITE_SUPABASE_ANON_KEY` está vazia.

**Como resolver:**
- **Localmente:** confirme que o arquivo se chama exatamente **`.env.local`** na raiz do repositório (junto ao `package.json`) e **reinicie** o servidor (`npm run dev`), pois o Vite só lê variáveis ao iniciar.
- **Na Vercel:** confira **Project Settings → Environment Variables**, garanta que as variáveis estão marcadas para *Production* (e *Preview*, se aplicável) e dispare um **Redeploy**.

---

## PowerShell bloqueando `npm`

No Windows PowerShell, é comum aparecer um erro como `npm.ps1 cannot be loaded because running scripts is disabled on this system`.

**Solução recomendada (sem alterar configurações de segurança do Windows):** use `npm.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

---

## Cache antigo no PWA / Service Worker

Como o Folga usa `vite-plugin-pwa` com Workbox e persistência em IndexedDB (`folga:react-query-v1`), uma aba aberta há muito tempo pode exibir assets antigos após um deploy.

**Como resolver:**
- **No desktop (Chrome/Edge):** abra o DevTools (`F12`) → aba **Application** → **Service Workers** → clique em **Unregister**; depois vá em **Storage** → **Clear site data** e recarregue com `Ctrl+Shift+R`.
- **No celular (PWA instalado):** feche completamente o app e abra novamente duas vezes com internet ativa (o `registerType: 'autoUpdate'` busca o novo bundle). Se persistir, remova o atalho da tela inicial e reinstale.
- **Apenas dados desatualizados:** fazer logout e login novamente executa `queryClient.clear()` e força o recarregamento do servidor.

---

## Erro *"O cadastro de novas contas está desativado neste projeto Supabase"*

Ocorre quando a opção **Allow new users to sign up** foi desligada em **Authentication → Providers → Email** no Supabase (recomendado para uso pessoal privado).

**Solução:** acesse o painel do Supabase em **Authentication → Users → Add user** para criar sua conta diretamente ou reative temporariamente o cadastro se quiser permitir novos usuários.

---

## Erro `404` ao recarregar `/extrato`, `/cartoes` ou `/fixas`

- **Na Vercel:** confirme que [`../vercel.json`](../vercel.json) está presente na raiz do repositório.
- **Em outra hospedagem estática:** configure uma regra de rewrite/fallback redirecionando todas as rotas desconhecidas para `/index.html` com status `200`.

---

## Erro *"Sem conexão. Conecte-se à internet para salvar esta alteração."*

Comportamento intencional para proteger a consistência financeira: leituras funcionam offline usando o cache do IndexedDB, mas mutações só são permitidas quando `navigator.onLine` é verdadeiro. Reconecte-se à internet e tente novamente.

---

## Sessão expirada ou erro ao autenticar

Se aparecer *"Sua sessão expirou. Entre novamente para continuar."*, clique em **Sair** (ou limpe os dados do site) e faça login novamente em `/auth`. Em ambiente local, confirme também que `http://localhost:5173/**` está listado em **Redirect URLs** no Supabase Auth.

---

## Veja também
- [Instalação local](./instalacao.md)
- [Banco de dados e RLS](./banco-de-dados.md)
- [FAQ](./faq.md)
