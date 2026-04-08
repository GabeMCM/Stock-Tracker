# 📦 Vivo Inventory System (v6.0 Hardened) 🛡️

Sistema de alta performance para controle de estoque serializado e gestão de ativos em tempo real. Desenvolvido para operações críticas que exigem **auditoria imutável**, **blindagem de dados** e **agilidade operacional**.

---

## 🧼 Blindagem Universal de ICCID (Normalização Instantânea)
A partir da **v6.0**, o sistema implementa uma camada de segurança onipresente que captura e normaliza automaticamente seriais de chips Vivo.
- **Remoção Automática de Prefixo (89)**: O sistema identifica e remove o padrão `89` no momento da bipagem ou digitação.
- **Integridade de Dados**: Garante que buscas, baixas e conferências funcionem sempre, independente da variação do input original.

---

## 🚀 Diferenciais Operacionais

### 🔐 Segurança de Acesso (RBAC)
- Controle granular de permissões por cargo (Gerente, Vendedor, Estoquista).
- Auditoria reversa imutável: Cada bipagem gera um rastro definitivo no banco de dados.

### ⏳ Fluxo de Reservas Inteligente
- Sistema de bloqueio temporário de 24h para produtos em negociação.
- Expiração automática sincronizada com o horário de Brasília (DF/SP).

### 🔍 Auditoria Reversa & Regularização
- Identificação instantânea de "sobras" ou itens não cadastrados durante a conferência manual.
- Fila de Regularização persistente para sanar divergências sem interromper o fluxo de vendas.

---

## 💾 Demonstração (Get Started)

Para visualizar o sistema em funcionamento com dados de exemplo, siga estes passos simples:
1.  Localize o arquivo `estoque_demo.db` na raiz do projeto.
2.  **Duplique e renomeie** o arquivo para `estoque.db`.
3.  Inicie o servidor e o cliente.
4.  **Login de Teste**:
    - **Gerente**: `Gerente Exemplo` / Senha: `admin`
    - **Vendedor**: `Vendedor Exemplo` / Senha: `1234`

---

## 📜 Regras de Negócio (Compliance)
O sistema opera sob um conjunto rigido de **29 Regras de Negócio (RN)** documentadas, garantindo que o estoque físico e o estoque sistêmico estejam sempre em perfeita sincronia.

---
> [!IMPORTANT]
> Este projeto foi desenvolvido para funcionar integralmente em rede local, sem dependência de serviços externos ou internet, preservando a privacidade e a resiliência da operação da loja física.
