const db = require('better-sqlite3')('estoque.db');
const triggers = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='trigger'").all();
console.log(JSON.stringify(triggers, null, 2));
