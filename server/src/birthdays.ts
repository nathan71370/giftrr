// Les anniversaires : la liste des prochains, et l'ajout en lot de personnes « anniversaire seulement ».
import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { viewerOf } from './accounts.ts';
import { fail, readState, text, type Ctx } from './app.ts';
import { messagesFor } from './messages.ts';
import { birthdays, birthdayText, fold, parseBirthday, type Birthday } from './occasions.ts';
import { allPeople, insertPerson } from './people.ts';
import type { State } from './types.ts';

export const MAX_DAYS = 366;
export const MAX_IMPORT = 1000;

/** Un anniversaire tel que l'API le renvoie. */
export type BirthdayOut = {
  id: number;
  name: string;
  /** « AAAA-MM-JJ », ou « --MM-JJ » quand l'année est inconnue */
  birthday: string;
  /** la prochaine fois qu'il tombe, AAAA-MM-JJ */
  next: string;
  days: number;
  /** l'âge fêté ce jour-là, si l'année est connue */
  age: number | null;
  giftTracking: boolean;
  gift: Birthday['gift'];
};

export function upcomingBirthdays(state: Pick<State, 'people' | 'gifts' | 'today'>, days?: number): BirthdayOut[] {
  return birthdays(state, days).map((b) => ({
    id: b.person.id, name: b.person.name, birthday: birthdayText(b.person)!, next: b.date, days: b.days, age: b.age, giftTracking: b.person.giftTracking, gift: b.gift,
  }));
}

type Entry = { id: number; name: string; birthday: string };
/**
 * `invalid_name`, `invalid_birthday` : ligne illisible. `already_set` : la personne a déjà cet anniversaire.
 * `different` : elle en a un autre, qu'on garde.
 */
export type SkipReason = 'invalid_name' | 'invalid_birthday' | 'already_set' | 'different';
export type ImportResult = { created: Entry[]; completed: Entry[]; skipped: { name: string | null; birthday: string | null; reason: SkipReason; id?: number }[] };

/**
 * Ajoute des anniversaires sans jamais créer de doublon : un nom déjà connu (casse et accents ignorés) n'est pas recréé,
 * on complète seulement ce qui lui manque (la date, ou l'année si le jour et le mois sont les mêmes).
 * Les nouvelles personnes sont « anniversaire seulement ».
 */
export function importBirthdays(db: DatabaseSync, entries: unknown[], now: number): ImportResult {
  const thisYear = new Date(now).getUTCFullYear();
  const out: ImportResult = { created: [], completed: [], skipped: [] };
  const known = new Map(allPeople(db).map((p) => [fold(p.name), p]));
  const fill = db.prepare('UPDATE people SET birth_day = ?, birth_month = ?, birth_year = ? WHERE id = ?');
  db.exec('BEGIN');
  try {
    for (const raw of entries) {
      const e = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const name = text(e.name, 60);
      const given = typeof e.birthday === 'string' ? e.birthday.trim() : null;
      if (!name) { out.skipped.push({ name: null, birthday: given, reason: 'invalid_name' }); continue; }
      const b = parseBirthday(e.birthday);
      if (!b || (b.year !== null && (b.year < 1900 || b.year > thisYear))) { out.skipped.push({ name, birthday: given, reason: 'invalid_birthday' }); continue; }
      const p = known.get(fold(name));
      if (!p) {
        const made = insertPerson(db, { name, birthDay: b.day, birthMonth: b.month, birthYear: b.year, relation: null, tastes: null, hidden: false, giftTracking: false }, now);
        known.set(fold(name), made);
        out.created.push({ id: made.id, name: made.name, birthday: birthdayText(made)! });
        continue;
      }
      const same = p.birthDay === b.day && p.birthMonth === b.month;
      if (p.birthDay === null || (same && p.birthYear === null && b.year !== null)) {
        fill.run(b.day, b.month, b.year, p.id);
        const done = { ...p, birthDay: b.day, birthMonth: b.month, birthYear: b.year };
        known.set(fold(name), done);
        out.completed.push({ id: p.id, name: p.name, birthday: birthdayText(done)! });
        continue;
      }
      out.skipped.push({ id: p.id, name: p.name, birthday: birthdayText(p), reason: same && (b.year === null || b.year === p.birthYear) ? 'already_set' : 'different' });
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return out;
}

export function registerBirthdays(app: Hono, ctx: Ctx): void {
  app.get('/api/birthdays', (c) => {
    const asked = c.req.query('days');
    const days = asked === undefined ? undefined : Number(asked);
    if (days !== undefined && (asked!.trim() === '' || !Number.isInteger(days) || days < 0 || days > MAX_DAYS)) return fail(c, 400, 'invalide', messagesFor(c).daysInvalid);
    const state = readState(ctx, viewerOf(c));
    return c.json({ today: state.today, birthdays: upcomingBirthdays(state, days) });
  });

  // Reçoit la liste elle-même : [{ name, birthday }].
  app.post('/api/birthdays/import', async (c) => {
    let list: unknown;
    try { list = await c.req.json(); } catch { list = null; }
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_IMPORT) return fail(c, 400, 'invalide', messagesFor(c).importInvalid);
    return c.json(importBirthdays(ctx.db, list, ctx.now()));
  });
}
