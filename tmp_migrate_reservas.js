const Database = require('better-sqlite3');
const db = new Database('./estoque.db');

try {
  console.log('Iniciando migração...');

  // 1. Novos Status
  db.prepare("INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (3, 'Aguardando Reserva')").run();
  db.prepare("INSERT OR IGNORE INTO tb_status_itens (id, nome_status) VALUES (4, 'Reservado')").run();
  console.log('Status inseridos.');

  // 2. Coluna permissoes em tb_cargos
  try {
    db.prepare("ALTER TABLE tb_cargos ADD COLUMN permissoes TEXT").run();
    console.log('Coluna permissoes adicionada.');
  } catch (e) {
    console.log('Coluna permissoes já existe ou erro: ', e.message);
  }

  // 3. Tabela tb_reservas
  db.prepare(`
    CREATE TABLE IF NOT EXISTS tb_reservas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      serial_item TEXT NOT NULL,
      solicitante_id INTEGER NOT NULL,
      autorizador_id INTEGER,
      data_solicitacao DATETIME DEFAULT CURRENT_TIMESTAMP,
      data_confirmacao DATETIME,
      data_expiracao DATETIME,
      status TEXT DEFAULT 'pendente',
      FOREIGN KEY(serial_item) REFERENCES tb_estoque_ativo(serial),
      FOREIGN KEY(solicitante_id) REFERENCES tb_colaboradores(id),
      FOREIGN KEY(autorizador_id) REFERENCES tb_colaboradores(id)
    )
  `).run();
  console.log('Tabela tb_reservas criada.');

  // 4. Tabela tb_notificacoes
  db.prepare(`
    CREATE TABLE IF NOT EXISTS tb_notificacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      mensagem TEXT NOT NULL,
      lida INTEGER DEFAULT 0,
      data_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(usuario_id) REFERENCES tb_colaboradores(id)
    )
  `).run();
  console.log('Tabela tb_notificacoes criada.');

  // 5. Popular Permissões
  db.prepare("UPDATE tb_cargos SET permissoes = 'ESTOQUE_VER,RESERVA_SOLICITAR,MINHAS_RESERVAS' WHERE id = 3").run();
  db.prepare("UPDATE tb_cargos SET permissoes = 'ESTOQUE_VER,RESERVA_SOLICITAR,RESERVA_APROVAR,CADASTRO_EDITAR,ENTRADA_EXECUTAR,CONFERENCIA_EXECUTAR' WHERE id = 2").run();
  db.prepare("UPDATE tb_cargos SET permissoes = 'TOTAL' WHERE id = 4").run();
  db.prepare("UPDATE tb_cargos SET permissoes = 'ESTOQUE_VER,ENTRADA_EXECUTAR,CONFERENCIA_EXECUTAR' WHERE id = 1").run();
  console.log('Permissões populadas.');

  console.log('Migração concluída com sucesso!');
} catch (err) {
  console.error('ERRO NA MIGRAÇÃO:', err);
  process.exit(1);
} finally {
  db.close();
}
