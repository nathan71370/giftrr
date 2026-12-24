// Accounts: with sign-in on, each person who signs in has their own gifts, budgets and received gifts,
// and sees the gifts someone else makes "with" them. People and occasions are one list for the household.
//
// Without sign-in, everything belongs to "the owner": account 0, or the first admin who ever signed in
// (who received what was there before). Every reading goes through the same rule, with or without sign-in.
import type { Context, MiddlewareHandler } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import type { Account } from './types.ts';

/** Who signed in, as the provider tells it. */
export type Identity = { sub: string; name: string; isAdmin: boolean };

/**
 * Sign-in, as the app needs it: `middleware(isPublic)` serves the sign-in routes and stops anyone without a session
 * outside the public paths; `identify` says who makes a request it let through (nobody on a public path).
 */
export type SignIn = {
  middleware(isPublic: (path: string) => boolean): MiddlewareHandler;
  identify(c: Context): Identity | undefined;
  /** address of the provider's account page, through the app */
  accountHref: string | null;
};

/** Who a request acts as: an account, or the owner (see above) without sign-in. */
export type Viewer = { id: number; name: string; admin: boolean };

const VIEWER = 'viewer';
export const viewerOf = (c: Context): Viewer => c.get(VIEWER as never) as Viewer;
export const setViewer = (c: Context, v: Viewer): void => { c.set(VIEWER as never, v as never); };

/** The account everything belonged to before accounts: 0 until an admin signs in for the first time. */
export function ownerId(db: DatabaseSync): number {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'owner_account'").get() as { value: string } | undefined;
  const id = row ? Number(row.value) : 0;
  return Number.isInteger(id) && id > 0 ? id : 0;
}
export const ownerViewer = (db: DatabaseSync): Viewer => ({ id: ownerId(db), name: '', admin: true });

export const allAccounts = (db: DatabaseSync): Account[] => db.prepare('SELECT id, name FROM accounts ORDER BY name COLLATE NOCASE, id').all() as unknown as Account[];

/** The person of the list this account says it is, or `null`. */
export function personOf(db: DatabaseSync, accountId: number): number | null {
  if (accountId <= 0) return null;
  const row = db.prepare('SELECT id FROM people WHERE account_id = ?').get(accountId) as { id: number } | undefined;
  return row?.id ?? null;
}

/**
 * The account of someone who signed in, created on their first visit. The first admin becomes the owner:
 * the gifts, budgets, saved ideas and received gifts noted before accounts existed become theirs.
 */
export function accountFor(db: DatabaseSync, who: Identity, now: number): Viewer {
  const name = who.name.trim().slice(0, 60) || '?';
  let row = db.prepare('SELECT id, name FROM accounts WHERE sub = ?').get(who.sub) as { id: number; name: string } | undefined;
  if (!row) {
    db.prepare('INSERT INTO accounts (sub, name, created_at) VALUES (?, ?, ?) ON CONFLICT(sub) DO NOTHING').run(who.sub, name, now);
    row = db.prepare('SELECT id, name FROM accounts WHERE sub = ?').get(who.sub) as { id: number; name: string };
  } else if (row.name !== name) {
    db.prepare('UPDATE accounts SET name = ? WHERE id = ?').run(name, row.id);
  }
  if (who.isAdmin && ownerId(db) === 0) {
    db.exec('BEGIN');
    try {
      db.prepare("INSERT INTO settings (key, value) VALUES ('owner_account', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(row.id));
      db.prepare('UPDATE gifts SET owner_id = ? WHERE owner_id = 0').run(row.id);
      db.prepare('UPDATE received SET owner_id = ? WHERE owner_id = 0').run(row.id);
      db.prepare('UPDATE OR REPLACE budgets SET account_id = ? WHERE account_id = 0').run(row.id);
      db.prepare('UPDATE OR REPLACE suggestions SET account_id = ? WHERE account_id = 0').run(row.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return { id: row.id, name, admin: who.isAdmin };
}
