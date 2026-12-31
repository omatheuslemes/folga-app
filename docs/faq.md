# Perguntas Frequentes (FAQ)

Respostas diretas às dúvidas mais comuns sobre o funcionamento e as regras do **Folga**.

---

### Por que o cartão não pede dia de fechamento e dia de vencimento?
Porque essas datas variam com fins de semana, feriados e regras de cada banco. Em vez de tentar adivinhar e jogar a compra no mês errado, você escolhe diretamente o **mês da 1ª fatura** ao lançar a compra (e pode definir o padrão *"mês atual"* ou *"próximo mês"* em **Fixas & Categorias → Preferências**).

### Por que no CSV a linha "Pagamento de fatura" aparece como `Não (evita dupla contagem)`?
Porque cada parcela individual do cartão já foi listada no CSV com `Entra nos gastos? = "Sim"` (para análise por categoria). Se você somar a coluna de valores no Excel, deve filtrar fora as linhas de pagamento de fatura para não contar a mesma despesa duas vezes. Veja [Arquitetura](./arquitetura.md#3-separação-fatura-vs-parcelas-sem-dupla-contagem).

### Qual é a diferença entre "Saldo previsto" e "Resultado previsto do mês"?
- **No mês atual:** o Folga mostra **Saldo previsto** (`saldo atual real + entradas pendentes do mês - saídas pendentes do mês`).
- **Em meses passados ou futuros:** mostra **Resultado previsto do mês** (apenas `entradas - saídas` daquele mês), sem somar meses intermediários que podem não estar totalmente preenchidos.

### Cadastrei um financiamento que já tinha parcelas pagas. Elas descontam do meu Saldo Atual?
**Não.** As parcelas anteriores ao uso do app entram com `origin = 'preexisting'` e `status = 'paid'`. Elas aparecem na barra de progresso do contrato para mostrar quanto já foi quitado, mas são ignoradas no saldo atual, no resumo mensal e na exportação CSV.

### Posso alterar ou excluir uma parcela `preexisting` ou `amortized`?
Por integridade histórica, a RPC `toggle_loan_installment` bloqueia a alteração de parcelas marcadas como `preexisting` ou `amortized`.

### O que acontece se eu editar uma conta fixa?
Você escolhe o escopo:
- **Só este mês:** cria ou altera apenas a linha daquele mês (`is_override = true`).
- **Este e os próximos:** atualiza a regra (ou faz *split* preservando os meses anteriores pagos intactos) e propaga a mudança para as ocorrências pendentes futuras.

### O Folga funciona sem internet?
- **Para consultar:** sim. Os últimos dados carregados ficam em cache no IndexedDB por até **24 horas**, e um banner discreto avisa que você está offline.
- **Para salvar/editar:** não. Para evitar conflitos ou duplicidade de valores financeiros, alterações exigem conexão ativa.

### O Folga tem conexão com bancos (Open Finance) ou IA?
Não. O projeto é propositalmente simples, privado e 100% manual: zero IA, zero Open Finance e zero dados enviados para serviços de terceiros além do seu próprio projeto Supabase.

### Como uso o app de forma 100% privada (só eu)?
Desative o cadastro público em **Authentication → Providers → Email** no Supabase e crie sua conta manualmente no painel. Veja [Deploy — Bloquear cadastros públicos](./deploy.md#bloquear-cadastros-públicos-uso-pessoal-privado).

### Onde ficam minhas categorias padrão se eu excluir uma?
O trigger `seed_user_defaults` só insere as 15 categorias iniciais quando o usuário ainda não tem nenhuma categoria. Categorias excluídas não são recriadas automaticamente; para uso reversível, prefira **arquivar** a categoria.

---

Não encontrou sua dúvida? Consulte [Solução de problemas](./solucao-de-problemas.md) ou abra uma issue no GitHub.
