# 📦 Inventory System

Sistema profissional de controle de estoque físico e gestão de reservas em tempo real, desenvolvido com foco em alta performance e segurança de auditoria (ACL Dinâmico).

---

## 🚀 Principais Funcionalidades

### 🔐 Gestão Dinâmica de Acessos (ACL)
- Controle granular de permissões por cargo via interface administrativa.
- Suporte a cargos de visibilidade total (Gerente) e restrita (Consultores/Estoquistas).
- Sincronização automática entre as telas liberadas no Frontend e as rotas protegidas no Backend.

### ⏳ Fluxo de Reservas 24h
- Solicitação de reserva de produtos pelo Consultor.
- Fila de trabalho para aprovação ou recusa pelo Gerente.
- Expiração automática de 24h e notificações em tempo real.

### 📦 Controle de Estoque Serializado
- Rastreabilidade total por serial único.
- Histórico imutável de movimentações (Entradas, Vendas, Transferências e Devoluções).
- Soft-delete em todas as tabelas base para preservação de auditoria (RN-25).

---

## 🛠️ Tecnologias Utilizadas

- **Frontend:** [React](https://react.dev/) + [Vite](https://vitejs.dev/) + [Lucide Icons](https://lucide.dev/)
- **Backend:** [Node.js](https://nodejs.org/) + [Express](https://expressjs.com/)
- **Banco de Dados:** [SQLite](https://www.sqlite.org/) (via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3))
- **Segurança:** Sistema ACL Customizado + Bcrypt Hashing

---

## 📦 Como Rodar o Projeto

### 1. Pré-requisitos
- Node.js instalado (v16+)
- NPM ou Yarn

### 2. Configuração do Servidor (Backend)
```bash
# Na raiz do projeto
npm install
npm run dev
```
O servidor iniciará na porta `2458`.

### 3. Configuração do Cliente (Frontend)
```bash
cd frontend
npm install
npm run dev
```
O painel estará disponível em `http://localhost:5173`.

---

## 📜 Regras de Negócio (RN)
O sistema segue rigorosamente 29 regras de negócio documentadas, garantindo que:
- Seriais sejam únicos e vinculados a um único SKU.
- Apenas itens disponíveis possam ser reservados.
- Históricos de venda e transferência sejam imutáveis para garantir compliance.

---

## 👤 Autor
Desenvolvido para operação interna de inventário.

---
> [!IMPORTANT]
> **Aviso de Migração:** O banco de dados `estoque.db` é criado automaticamente no primeiro boot (`npm run dev`) com as tabelas e triggers base.
