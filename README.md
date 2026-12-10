# Orçamento Mensal

App de controle financeiro mensal em português, construído como um Muse Space (TypeScript + React + Drizzle).

## O que faz

- **Receitas e despesas**: cadastro com descrição, valor, categoria e data.
- **Orçamento mensal**: teto total do mês e limites por categoria, com saldo restante, barra de progresso e alerta de estouro por categoria.
- **Navegação por mês**: cada mês é isolado; dá para voltar e avançar entre os meses.
- **Análise da Miku**: um painel que lê os números reais do mês e devolve um resumo, observações concretas e uma dica prática.
- **Impostos**: calculadora de salário CLT (INSS progressivo 2025 e IRPF mensal, com comparação entre deduções legais e desconto simplificado) e IR regressivo de renda fixa. Apenas educacional — não é recomendação fiscal.
- **Investir**: registro de investimentos (nome, tipo, valor aplicado, valor atual, data) com total investido, valor atual e rendimento.
- **Planejar**: a Miku monta uma sugestão de plano para o próximo mês a partir dos números reais do mês exibido (teto sugerido, meta de economia e distribuição por categoria), que pode ser aplicada como orçamento do mês com um toque.

## Dados

Todos os dados são digitados pelo usuário no app (transações, orçamentos, categorias, investimentos). Não há sincronização com banco ou corretora, não há movimentação de dinheiro real e não há recomendação de investimento específica.

O orçamento de dezembro de 2026 (R$ 2.500: Alimentação R$ 1.300, Transporte R$ 750, Farmácia R$ 100, Outros R$ 350) vem pré-carregado como semente única no app — não faz parte deste código.

## Estrutura

- `client/` — interface React
- `server/src/actions.ts` — ações do servidor
- `server/src/schema.ts` — esquema do banco
- `drizzle/` — migrações SQL
- `DATA-PLAN.md` — plano de dados e decisões do projeto
