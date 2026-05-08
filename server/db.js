const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = process.env.DB_PATH || './data/app.db';
const resolvedDbPath = path.resolve(process.cwd(), dbPath);
const dir = path.dirname(resolvedDbPath);

if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const db = new Database(resolvedDbPath);
db.pragma('journal_mode = WAL');

function rebuildUsersTableIfLegacyRoleConstraint() {
  const table = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get();

  if (!table?.sql) return;

  const legacyConstraint = "CHECK(role IN ('graduate', 'alumni', 'both'))";
  if (!table.sql.includes(legacyConstraint)) return;

  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN TRANSACTION;

    CREATE TABLE users_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('undergraduate', 'graduate', 'alumni', 'both')),
      email_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    INSERT INTO users_new (id, email, password_hash, role, email_verified, created_at, updated_at)
    SELECT id, email, password_hash, role, email_verified, created_at, updated_at FROM users;

    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;

    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

function ensureProfileColumns() {
  const rows = db.prepare('PRAGMA table_info(profiles)').all();
  const cols = new Set(rows.map((x) => x.name));

  const candidates = [
    ['current_status', 'TEXT'],
    ['future_cities', 'TEXT'],
    ['meet_frequency', 'TEXT'],
    ['availability_slots', 'TEXT'],
    ['max_travel_hours', 'INTEGER'],
    ['next_hangzhou_date', 'TEXT'],
    ['avatar', 'TEXT'],
    ['photos', 'TEXT'],
    ['grade', 'TEXT'],
    ['hobbies', 'TEXT']
  ];

  candidates.forEach(([name, type]) => {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE profiles ADD COLUMN ${name} ${type}`);
    }
  });
}

function migrate() {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(sql);
  rebuildUsersTableIfLegacyRoleConstraint();
  ensureProfileColumns();
}

module.exports = { db, migrate };
