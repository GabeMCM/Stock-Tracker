# Controle e conciliação de estoque

Gestão de estoque com importação CSV, reservas, transferências e conciliação de vendas.

**Estado:** Aplicação em evolução.

## Tecnologias

TypeScript, Node.js, Express, SQLite, React.

## Problema e abordagem

O projeto aproxima o estoque físico dos registros de movimentação e venda, incluindo identificação de itens, conferência e tratamento de pendências.

- Importação CSV com regras de normalização e transação.
- Conciliação de relatórios de vendas.
- Reservas, transferências e histórico de movimentações.
- API Express, armazenamento SQLite e interface React.

A interface possui seu próprio manifesto em `frontend/package.json`. O backend é iniciado pela tarefa `dev` do manifesto raiz. Antes de executar, configure uma base isolada e confirme que a base de demonstração contém somente dados fictícios. Os testes estão em `tests/`; o comando atual do manifesto precisa de adaptação para shells Unix.

## Como o projeto está organizado

- [`src/domain/services/ImportacaoCSVService.ts`](src/domain/services/ImportacaoCSVService.ts)
- [`src/domain/services/FechamentoVendasService.ts`](src/domain/services/FechamentoVendasService.ts)
- [`tests/estoque.test.ts`](tests/estoque.test.ts)

## Exploração e execução

Dependências e comandos estão definidos em [`package.json`](package.json), [`frontend/package.json`](frontend/package.json).

As instruções técnicas anteriores foram preservadas em [Documentação anterior](https://github.com/GabeMCM/Stock-Tracker/blob/097a227f6334bede2dc3b5155ab9799d2ab3dea6/README.md). Elas podem conter referências específicas do ambiente original.

Esta apresentação foi preparada a partir de leitura estática do código. A execução, as integrações externas e os testes da aplicação não foram validados nesta revisão.

## Escopo e limitações

Validar anonimização da base demonstrativa; scripts de teste usam sintaxe de ambiente do Windows.
