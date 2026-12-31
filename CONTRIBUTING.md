# Guia de Contribuição

Obrigado pelo interesse em contribuir com o **Folga**! Este guia descreve o fluxo esperado para reportar bugs, sugerir melhorias e enviar Pull Requests.

---

## Princípios do projeto

Antes de propor uma alteração, leve em conta os pilares documentados em [`./docs/decisoes.md`](./docs/decisoes.md):

- **Simplicidade intencional:** sem IA, sem Open Finance e sem dependências pagas ou proprietárias.
- **Integridade numérica:** valores monetários sempre em **centavos inteiros** (`bigint` no banco, `number` inteiro no client).
- **Datas locais puras:** strings `'YYYY-MM-DD'` / `'YYYY-MM-01'` — nunca use `new Date("YYYY-MM-DD")`.
- **Segurança e privacidade:** nunca versione `.env`, `.env.local`, chaves `service_role`, UUIDs reais ou dados financeiros pessoais.

---

## Como reportar bugs ou sugerir melhorias

Use os templates em [`.github/ISSUE_TEMPLATE/`](./.github/ISSUE_TEMPLATE/):
- **Bug:** abra uma issue com o modelo [`bug_report.md`](./.github/ISSUE_TEMPLATE/bug_report.md).
- **Nova funcionalidade / melhoria:** abra uma issue com o modelo [`feature_request.md`](./.github/ISSUE_TEMPLATE/feature_request.md).

---

## Fluxo de desenvolvimento (Pull Requests)

1. Faça um **fork** do repositório e clone localmente.
2. Siga [`./docs/instalacao.md`](./docs/instalacao.md) para configurar o ambiente local e o Supabase.
3. Crie uma branch descritiva a partir da branch principal:
   ```bash
   git checkout -b feat/nome-curto-da-mudanca
   # ou: fix/correcao-x | docs/ajuste-y | refactor/melhoria-z
   ```
4. Implemente sua alteração mantendo o escopo focado e enxuto.
5. **Adicione ou atualize testes unitários** (Vitest) para regras de negócio em `src/lib/` ou helpers.
6. **Atualize a documentação** sempre que alterar rotas, RPCs, tabelas, variáveis de ambiente ou comportamento visível.
7. Execute as verificações obrigatórias antes de abrir o PR:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
   *(No Windows PowerShell, se necessário, use `npm.cmd`.)*
8. Faça commit seguindo **Conventional Commits** (ex.: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
9. Envie sua branch e abra um Pull Request preenchendo o checklist de [`.github/pull_request_template.md`](./.github/pull_request_template.md).

---

## Padrão de commits

Exemplos:
- `feat: adiciona filtro por categoria no extrato`
- `fix: evita dupla contagem ao reabrir fatura paga`
- `docs: atualiza contrato da RPC create_loan`
- `test: cobre parse de valores negativos em money.ts`

---

## Código de conduta

Ao participar deste repositório, você concorda em seguir o [`./CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).
