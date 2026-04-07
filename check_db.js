const db = require('./src/database/db').default;
const tables = ['tb_colaboradores', 'tb_materiais', 'tb_locais_armazenamento', 'tb_tipos_materiais', 'tb_cargos'];

tables.forEach(t => {
    const info = db.prepare(`PRAGMA table_info(${t})`).all();
    console.log(`Table: ${t}`);
    console.log(info.map(c => c.name));
});

console.log("\nTRIGGERS:");
console.log(db.prepare("SELECT name, sql FROM sqlite_master WHERE type='trigger'").all());
