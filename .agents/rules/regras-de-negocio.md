---
trigger: always_on
---

# Regras de Negócio — Sistema de Controle de Estoque

---

## 1. Regras sobre Produtos e Cadastros

**RN-01 — Unicidade do SKU**
Não podem existir dois produtos cadastrados com o mesmo código de material (SKU). O sistema deve impedir o cadastro duplicado.

**RN-02 — Unicidade do Serial**
Cada item físico é identificado por um serial único. Não pode existir mais de um item com o mesmo serial no sistema, independentemente do produto ao qual pertence.

**RN-03 — Serial vinculado a um único produto**
Um serial sempre está associado a exatamente um produto (SKU). Essa associação é definida no momento da entrada no estoque e não pode ser alterada posteriormente.

**RN-04 — Unicidade do Local de Armazenamento**
Não podem existir dois locais cadastrados com o mesmo nome. O sistema deve impedir duplicidade.

**RN-05 — Local de armazenamento deve ser pré-cadastrado**
Um item só pode ser associado a um local que já exista no cadastro de locais. Não é permitido informar um local livre ou inexistente.

**RN-06 — Local de armazenamento é opcional na entrada**
O responsável pode registrar a entrada de produtos sem informar o local de armazenamento. O campo não é obrigatório.

---

## 2. Regras sobre Status dos Itens

**RN-07 — Somente itens disponíveis podem ser retirados**
Um item só pode ser registrado em uma solicitação (retirada para atendimento) se seu status for **disponível**. Itens em trânsito, vendidos ou transferidos não podem ser retirados novamente.

**RN-08 — Somente itens disponíveis podem ser transferidos**
Uma transferência só pode ser registrada para itens com status **disponível**. Se o item estiver em trânsito, a solicitação precisa ser resolvida antes da transferência.

**RN-09 — Itens vendidos e transferidos são definitivos**
Os status **vendido** e **transferido** são irreversíveis. Um item que atingiu um desses estados não pode retornar ao estoque ativo nem mudar para outro status.

**RN-10 — Devolução só é possível para itens em trânsito**
Apenas itens com status **em trânsito** podem ser devolvidos ao estoque. A devolução retorna o item ao status **disponível**.

**RN-11 — Venda só é possível para itens em trânsito**
O registro de venda manual só pode ser realizado sobre itens que estejam com status **em trânsito**.

---

## 3. Regras sobre Solicitações

**RN-12 — Uma solicitação pode conter múltiplos itens**
Um vendedor pode registrar a retirada de vários produtos em uma única solicitação. Todos os itens vinculados a essa solicitação passam ao status **em trânsito** simultaneamente.

**RN-13 — Cada item é resolvido individualmente**
Dentro de uma solicitação com múltiplos itens, cada item é resolvido de forma independente. Um pode ser marcado como vendido enquanto outro ainda está em trânsito ou é devolvido.

**RN-14 — Identificação do vendedor é obrigatória**
Toda solicitação deve estar associada a um responsável identificado. Não é permitido registrar uma retirada sem informar o nome ou identificação do vendedor.

**RN-15 — Data e hora são registradas automaticamente**
O sistema registra automaticamente a data e hora de cada solicitação no momento em que ela é criada. Esse dado não pode ser alterado manualmente.

---

## 4. Regras sobre Registro de Venda

**RN-16 — Número da venda é obrigatório**
Para registrar uma venda manualmente, o número da venda deve ser informado. O sistema não permite salvar um registro de venda sem esse dado.

**RN-17 — Um serial não pode ter duas vendas registradas**
Cada serial só pode ter um registro de venda. Uma vez marcado como vendido, o item não pode ser vendido novamente.

**RN-18 — Importação não sobrescreve vendas já registradas**
Durante a importação do relatório de vendas, se um serial já estiver com status **vendido** no sistema, o item é ignorado ou sinalizado — sem alteração de dados.

---

## 5. Regras sobre Importação de Relatórios

**RN-19 — Formato do arquivo deve ser válido**
O sistema só aceita arquivos no formato esperado (CSV com a estrutura correta). Arquivos em formato inválido ou com estrutura incorreta devem ser rejeitados sem realizar nenhuma alteração no sistema.

**RN-20 — Seriais não encontrados são tratados como exceção**
Se um serial presente no arquivo importado não existir no sistema, ele não é criado automaticamente. O sistema sinaliza o item como exceção para análise manual.

**RN-21 — A importação não é desfeita parcialmente**
Se a importação for interrompida ou resultar em erro geral, nenhuma alteração deve ser aplicada ao sistema. O processamento deve ser completo ou totalmente cancelado.

---

## 6. Regras sobre Conferência de Estoque

**RN-22 — A conferência não altera o estoque**
O processo de conferência com o relatório da administradora é apenas de leitura e comparação. Ele não modifica o status de nenhum item automaticamente.

**RN-23 — Classificação dos itens na conferência é automática**
O sistema atribui automaticamente o resultado da comparação para cada serial, seguindo as regras:

| Situação | Resultado |
|---|---|
| Serial presente nos dois sistemas e disponível | OK |
| Serial no relatório da administradora, ausente no sistema interno | Falta |
| Serial no sistema interno, ausente no relatório da administradora | Sobra |
| Serial vendido internamente, ainda listado pela administradora | Vendido |
| Serial transferido internamente | Transferido |
| Serial em trânsito no momento da conferência | Em trânsito |

**RN-24 — O relatório de conferência pode ser exportado**
O resultado da conferência deve poder ser exportado para uso externo, sem que isso altere nenhum dado do sistema.

---

## 7. Regras sobre Histórico

**RN-25 — O histórico é imutável**
Nenhum registro de movimentação pode ser editado ou excluído após ser criado. O histórico é apenas para consulta.

**RN-26 — Todo evento gera um registro no histórico**
Cada operação relevante — entrada, retirada, venda, devolução, transferência — deve gerar automaticamente um registro no histórico do item, com data, hora e responsável.

**RN-27 — Itens transferidos ou vendidos permanecem consultáveis**
Mesmo após sair do estoque ativo, um item e todo o seu histórico de movimentações devem continuar acessíveis para consulta.

---

## 8. Regras sobre Acesso e Uso Simultâneo

**RN-28 — O sistema opera em rede local**
O sistema deve permitir acesso simultâneo por múltiplos computadores na mesma rede local, com todos trabalhando sobre os mesmos dados atualizados.

**RN-29 — Não há dependência de serviços externos**
O sistema deve funcionar integralmente sem conexão com a internet ou serviços externos. Toda operação ocorre dentro da rede local da loja.

---

> Essas regras de negócio formam a base de comportamento esperado do sistema e devem guiar todas as decisões de implementação nas etapas seguintes.