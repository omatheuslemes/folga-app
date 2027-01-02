# Deploy na Vercel e Instalação PWA

O Folga é publicado de forma 100% gratuita usando **Vercel** (hospedagem estática + HTTPS) e **Supabase** (Auth e PostgreSQL).

- **URL de produção oficial:** **[https://folgaone.vercel.app](https://folgaone.vercel.app)**

---

## 1. Preparar o projeto Supabase para produção

Antes do primeiro acesso em produção, confirme no painel do Supabase:

1. Os 4 scripts de [`../supabase/`](../supabase/) foram executados na ordem (`001` → `002` → `003` → `004`).
2. O bloco complementar de `GRANT` (veja [Instalação](./instalacao.md#4-permissões-grant-obrigatórias-em-projetos-restritos)) foi executado para evitar erro `403`.
3. Em **Authentication → URL Configuration**:
   - **Site URL:** `https://folgaone.vercel.app` (ou o domínio do seu fork).
   - **Redirect URLs:** adicione `https://folgaone.vercel.app/**` e `http://localhost:5173/**` (para testes locais).

### Bloquear cadastros públicos (uso pessoal privado)

Se a sua instância do Folga for apenas para uso próprio ou familiar:

1. No Supabase, vá em **Authentication → Providers → Email** (ou **Sign In / Providers → Allow new users to sign up**).
2. Desative **Allow new users to sign up**.
3. Crie sua conta manualmente em **Authentication → Users → Add user** (com e-mail confirmado).
   - O trigger `on_auth_user_created` criará automaticamente `user_settings` e as 15 categorias padrão.
   - Se alguém tentar usar a aba *Criar conta* na tela `/auth`, o `AuthProvider` já traduz o erro para *"O cadastro de novas contas está desativado neste projeto Supabase."*

---

## 2. Publicar na Vercel (plano gratuito)

1. Acesse [vercel.com](https://vercel.com/) e clique em **Add New… → Project**.
2. Importe o repositório `folga-app` (ou o seu fork no GitHub).
3. Mantenha as configurações detectadas pelo preset **Vite**:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Em **Environment Variables**, cadastre exatamente:
   - `VITE_SUPABASE_URL` → URL do seu projeto Supabase
   - `VITE_SUPABASE_ANON_KEY` → chave pública `anon` (nunca `service_role`)
5. Clique em **Deploy**.

O arquivo [`../vercel.json`](../vercel.json) já contém o rewrite SPA para evitar erro `404` ao abrir ou recarregar rotas como `/extrato`, `/cartoes` ou `/ajustes`:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

> [!TIP]
> Sempre que alterar variáveis de ambiente na Vercel, execute um **Redeploy**, pois o Vite incorpora variáveis `VITE_*` em tempo de build.

---

## 3. Instalar como PWA no celular

Com HTTPS ativo na Vercel e o manifesto gerado por `vite-plugin-pwa`, o Folga pode ser instalado como aplicativo em tela cheia (`display: standalone`).

### iPhone / iPad (Safari)
1. Abra `https://folgaone.vercel.app` no **Safari**.
2. Toque no ícone de **Compartilhar** (quadrado com seta para cima).
3. Role a lista e toque em **Adicionar à Tela de Início**.
4. Confirme o nome **Folga** e toque em **Adicionar**.

### Android (Google Chrome)
1. Abra `https://folgaone.vercel.app` no **Chrome**.
2. Toque no banner **Instalar app** (ou no menu `⋮` → **Instalar app** / **Adicionar à tela inicial**).
3. Confirme em **Instalar**.

### Como funcionam as atualizações do PWA
O `vite-plugin-pwa` está configurado com `registerType: 'autoUpdate'`. Após um novo deploy, o Service Worker baixa a nova versão em segundo plano. Se uma versão antiga ficar presa no cache, veja [Solução de problemas](./solucao-de-problemas.md#cache-antigo-no-pwa--service-worker).

---

## Veja também
- [Instalação local](./instalacao.md)
- [Arquitetura offline-first](./arquitetura.md)
- [Solução de problemas](./solucao-de-problemas.md)
