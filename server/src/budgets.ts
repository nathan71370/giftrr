// Budgets: what one plans to spend on a person for their birthday or for Christmas, every year.
import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { viewerOf } from './accounts.ts';
import { body, fail, type Ctx } from './app.ts';
import { messagesFor } from './messages.ts';
import { YEARLY_OCCASIONS, type Budget, type YearlyOccasion } from './types.ts';

/** The budgets of one account: each account plans its own spending. */
export const allBudgets = (db: DatabaseSync, me: number): Budget[] =>
  db.prepare('SELECT person_id AS personId, occasion, amount FROM budgets WHERE account_id = ? ORDER BY person_id, occasion').all(me) as unknown as Budget[];

export function registerBudgets(app: Hono, { db }: Ctx): void {
  // Sets several budgets at once (a whole Christmas); an amount of null or 0 removes the budget.
  app.post('/api/budgets', async (c) => {
    const m = messagesFor(c);
    const me = viewerOf(c).id;
    const list = (await body(c)).budgets;
    if (!Array.isArray(list) || list.length === 0 || list.length > 1000) return fail(c, 400, 'invalide', m.budgetInvalid);
    const todo: { personId: number; occasion: YearlyOccasion; amount: number | null }[] = [];
    for (const item of list as unknown[]) {
      const b = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      if (!Number.isInteger(b.personId) || !YEARLY_OCCASIONS.includes(b.occasion as YearlyOccasion)) return fail(c, 400, 'invalide', m.budgetInvalid);
      if (!db.prepare('SELECT 1 FROM people WHERE id = ?').get(b.personId as number)) return fail(c, 404, 'introuvable', m.personGone);
      const amount = b.amount ?? null;
      if (amount !== null && (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000)) return fail(c, 400, 'invalide', m.budgetAmount);
      todo.push({ personId: b.personId as number, occasion: b.occasion as YearlyOccasion, amount: amount ? Math.round(amount * 100) / 100 : null });
    }
    db.exec('BEGIN');
    try {
      const set = db.prepare('INSERT INTO budgets (account_id, person_id, occasion, amount) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, person_id, occasion) DO UPDATE SET amount = excluded.amount');
      const unset = db.prepare('DELETE FROM budgets WHERE account_id = ? AND person_id = ? AND occasion = ?');
      for (const b of todo) {
        if (b.amount === null) unset.run(me, b.personId, b.occasion);
        else set.run(me, b.personId, b.occasion, b.amount);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return c.json({ budgets: allBudgets(db, me) });
  });
}
