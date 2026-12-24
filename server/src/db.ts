import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      birth_day INTEGER,
      birth_month INTEGER,
      birth_year INTEGER,
      relation TEXT,
      tastes TEXT,
      created_at INTEGER NOT NULL
    );
    -- Une idée ou un cadeau acheté. « Offert » se déduit de la date de l'occasion, il n'est pas stocké.
    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('idea', 'bought')),
      occasion TEXT CHECK (occasion IN ('birthday', 'christmas', 'treat')),
      year INTEGER,
      -- seulement pour un plaisir d'offrir ; anniversaire et Noël se calculent
      date TEXT,
      price REAL,
      place TEXT,
      -- address of the product page
      link TEXT,
      note TEXT,
      rating REAL,
      created_at INTEGER NOT NULL
    );
    -- Une ligne par destinataire : plusieurs pour un cadeau commun.
    CREATE TABLE IF NOT EXISTS gift_people (
      gift_id INTEGER NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      PRIMARY KEY (gift_id, person_id)
    );
    CREATE INDEX IF NOT EXISTS gift_people_person ON gift_people(person_id);
    -- A budget per person for an occasion that comes back every year (birthday, Christmas).
    CREATE TABLE IF NOT EXISTS budgets (
      -- whose budget it is (see accounts.ts); 0 without sign-in
      account_id INTEGER NOT NULL DEFAULT 0,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      occasion TEXT NOT NULL CHECK (occasion IN ('birthday', 'christmas')),
      amount REAL NOT NULL,
      PRIMARY KEY (account_id, person_id, occasion)
    );
    -- The last ideas the AI suggested for a person, kept so they are still there on the next visit.
    CREATE TABLE IF NOT EXISTS suggestions (
      -- who asked (see accounts.ts); 0 without sign-in
      account_id INTEGER NOT NULL DEFAULT 0,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      occasion TEXT,
      budget REAL,
      hint TEXT,
      ideas TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (account_id, person_id)
    );
    -- An occasion of one's own that comes back every year: a fixed day of a month, or the n-th weekday of a month.
    CREATE TABLE IF NOT EXISTS custom_occasions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      month INTEGER NOT NULL,
      day INTEGER,
      week INTEGER,
      weekday INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS custom_occasion_people (
      custom_id INTEGER NOT NULL REFERENCES custom_occasions(id) ON DELETE CASCADE,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      PRIMARY KEY (custom_id, person_id)
    );
    -- A gift one received, from one person or several, with the occasion and the year.
    CREATE TABLE IF NOT EXISTS received (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      occasion TEXT NOT NULL CHECK (occasion IN ('birthday', 'christmas', 'treat')),
      year INTEGER NOT NULL,
      note TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS received_people (
      received_id INTEGER NOT NULL REFERENCES received(id) ON DELETE CASCADE,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      PRIMARY KEY (received_id, person_id)
    );
    CREATE INDEX IF NOT EXISTS received_people_person ON received_people(person_id);
    -- Someone who signed in (see accounts.ts): "sub" is their identifier at the sign-in provider.
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sub TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    -- The accounts a gift is made with, besides the one that noted it: they see it and can change it.
    CREATE TABLE IF NOT EXISTS gift_accounts (
      gift_id INTEGER NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL,
      PRIMARY KEY (gift_id, account_id)
    );
    -- Réglages partagés par tous les appareils (la devise).
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  // Bases créées avant le mode masqué.
  const cols = db.prepare('PRAGMA table_info(people)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'hidden')) db.exec('ALTER TABLE people ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
  // Bases créées avant les personnes « anniversaire seulement » : tout le monde garde son suivi des cadeaux.
  if (!cols.some((c) => c.name === 'gift_tracking')) db.exec('ALTER TABLE people ADD COLUMN gift_tracking INTEGER NOT NULL DEFAULT 1');
  // Databases created before the gift link. "Where" used to hold "a shop or a link": an address found there moves to the link.
  const giftCols = db.prepare('PRAGMA table_info(gifts)').all() as { name: string }[];
  if (!giftCols.some((c) => c.name === 'link')) {
    db.exec('ALTER TABLE gifts ADD COLUMN link TEXT');
    db.exec("UPDATE gifts SET link = place, place = NULL WHERE (place LIKE 'http://%' OR place LIKE 'https://%') AND place NOT LIKE '% %'");
  }
  // Databases created before the occasions of one's own. Such a gift is stored as a "treat" with its date, plus this link;
  // when the occasion is deleted the gift stays, as a plain "just because" gift on that date.
  if (!giftCols.some((c) => c.name === 'custom_id')) db.exec('ALTER TABLE gifts ADD COLUMN custom_id INTEGER REFERENCES custom_occasions(id) ON DELETE SET NULL');
  // Databases created before accounts: everything there belongs to account 0, the owner (see accounts.ts).
  if (!giftCols.some((c) => c.name === 'owner_id')) db.exec('ALTER TABLE gifts ADD COLUMN owner_id INTEGER NOT NULL DEFAULT 0');
  const has = (table: string, col: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);
  if (!has('received', 'owner_id')) db.exec('ALTER TABLE received ADD COLUMN owner_id INTEGER NOT NULL DEFAULT 0');
  // The person of the list an account says it is: the gifts for that person are never shown to that account.
  if (!cols.some((c) => c.name === 'account_id')) db.exec('ALTER TABLE people ADD COLUMN account_id INTEGER');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS people_account ON people(account_id) WHERE account_id IS NOT NULL');
  // Budgets and saved ideas were one per person: they become one per account and person.
  if (!has('budgets', 'account_id')) {
    db.exec(`BEGIN;
      ALTER TABLE budgets RENAME TO budgets_before_accounts;
      CREATE TABLE budgets (
        account_id INTEGER NOT NULL DEFAULT 0,
        person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        occasion TEXT NOT NULL CHECK (occasion IN ('birthday', 'christmas')),
        amount REAL NOT NULL,
        PRIMARY KEY (account_id, person_id, occasion)
      );
      INSERT INTO budgets (account_id, person_id, occasion, amount) SELECT 0, person_id, occasion, amount FROM budgets_before_accounts;
      DROP TABLE budgets_before_accounts;
      COMMIT;`);
  }
  if (!has('suggestions', 'account_id')) {
    db.exec(`BEGIN;
      ALTER TABLE suggestions RENAME TO suggestions_before_accounts;
      CREATE TABLE suggestions (
        account_id INTEGER NOT NULL DEFAULT 0,
        person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        occasion TEXT,
        budget REAL,
        hint TEXT,
        ideas TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (account_id, person_id)
      );
      INSERT INTO suggestions (account_id, person_id, occasion, budget, hint, ideas, created_at) SELECT 0, person_id, occasion, budget, hint, ideas, created_at FROM suggestions_before_accounts;
      DROP TABLE suggestions_before_accounts;
      COMMIT;`);
  }
  return db;
}
