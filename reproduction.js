const db = require('better-sqlite3')('estoque.db');
db.pragma('foreign_keys = ON');

try {
    // Tenta atualizar um colaborador que SABEMOS que tem FKs (ex: id 1)
    console.log("Testando UPDATE em tb_colaboradores id=1...");
    const res = db.prepare("UPDATE tb_colaboradores SET ativo = 0 WHERE id = 1").run();
    console.log("Resultado:", res);
} catch (err) {
    console.error("ERRO NO UPDATE:", err.message);
}

try {
    // Tenta um DELETE real para comparar o erro
    console.log("\nTestando DELETE REAL em tb_colaboradores id=1...");
    db.prepare("DELETE FROM tb_colaboradores WHERE id = 1").run();
} catch (err) {
    console.error("ERRO NO DELETE:", err.message);
}
