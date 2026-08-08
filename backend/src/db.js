const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'linksnap.db'));

db.pragma('journal_mode = WAL');

// Core table: one row per shortened link
db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    long_url TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);

// One row per click — kept separate from `links` so writes on the hot
// redirect path never lock/rewrite the links table itself.
db.exec(`
  CREATE TABLE IF NOT EXISTS clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    link_id INTEGER NOT NULL,
    clicked_at INTEGER NOT NULL,
    referrer TEXT,
    browser TEXT,
    device TEXT,
    FOREIGN KEY (link_id) REFERENCES links(id)
  );
`);

db.exec(`CREATE INDEX IF NOT EXISTS idx_clicks_link_id ON clicks(link_id);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_links_code ON links(code);`);

module.exports = db;
