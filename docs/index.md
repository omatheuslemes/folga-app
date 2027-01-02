# Documentação do Folga

Bem-vindo à documentação técnica e operacional do **Folga** — um PWA de controle financeiro pessoal **offline-first**, construído em português do Brasil com React 19, TypeScript, Tailwind CSS v4, TanStack Query + IndexedDB e Supabase.

Aplicação em produção: **[https://folgaone.vercel.app](https://folgaone.vercel.app)**

> [!TIP]
> Esta documentação é mantida inteiramente em Markdown GFM com diagramas **Mermaid** nativos, navegável diretamente no GitHub sem depender de ferramentas de build pagas ou externas.

---

## Navegação rápida por objetivo

### Quero usar ou instalar o Folga
- [Instalação e ambiente local](./instalacao.md) — Node.js, projeto Supabase, ordem dos SQLs, bloco de `GRANT` e notas para Windows PowerShell.
- [Deploy e instalação PWA](./deploy.md) — publicação gratuita na Vercel, Supabase Auth (inclusive modo privado) e instalação no iPhone/Android.
- [Perguntas frequentes (FAQ)](./faq.md) — regras de cartões, financiamentos, CSV, projeção de saldo e modo offline.
- [Solução de problemas](./solucao-de-problemas.md) — erro `403` no Supabase, cache do Service Worker, `npm.cmd` no PowerShell e `.env.local`.

### Quero entender ou evoluir o código
- [Arquitetura e regras financeiras](./arquitetura.md) — PWA offline-first, fluxo React Query + IndexedDB + Supabase e diagrama Mermaid.
- [Banco de dados e RLS](./banco-de-dados.md) — 10 tabelas, índices, triggers, seed automático, políticas RLS, `GRANT`s e diagrama ERD.
- [API: RPCs do Supabase e Rotas SPA](./api.md) — contrato completo das 6 RPCs `SECURITY INVOKER` e das rotas do frontend.
- [Decisões de arquitetura (ADRs)](./decisoes.md) — o *porquê* por trás das escolhas técnicas do Folga.

### Quero contribuir ou acompanhar versões
- [Guia de contribuição](../CONTRIBUTING.md)
- [Código de conduta](../CODE_OF_CONDUCT.md)
- [Histórico de alterações (Changelog)](../CHANGELOG.md)
- [Especificação de capturas de tela](./assets/README.md)

---

## Mapa completo de arquivos

| Arquivo | Escopo |
| --- | --- |
| [`./arquitetura.md`](./arquitetura.md) | Camadas do PWA, cache offline, auth, tema, regras financeiras e diagrama de fluxo |
| [`./instalacao.md`](./instalacao.md) | Setup local completo, scripts SQL (`001`–`004`), `GRANT`s e comandos `npm` / `npm.cmd` |
| [`./banco-de-dados.md`](./banco-de-dados.md) | Modelo relacional, constraints, triggers, RLS, `GRANT`s e ERD em Mermaid |
| [`./api.md`](./api.md) | Rotas SPA e referência detalhada das 6 RPCs do Supabase com exemplos |
| [`./deploy.md`](./deploy.md) | Deploy na Vercel, configuração do Supabase Auth e instalação como app |
| [`./decisoes.md`](./decisoes.md) | ADRs concisos (centavos inteiros, datas locais, sem dupla contagem, offline-first) |
| [`./faq.md`](./faq.md) | Respostas diretas às dúvidas mais comuns |
| [`./solucao-de-problemas.md`](./solucao-de-problemas.md) | Checklist prático para resolver erros conhecidos |
| [`./assets/README.md`](./assets/README.md) | Lista de prints esperados pelo `README.md` |

Voltar para o [README principal](../README.md).
