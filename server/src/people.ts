import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { viewerOf } from './accounts.ts';
import { body, fail, text, type Ctx } from './app.ts';
import { allGifts, giftsFor } from './gifts.ts';
import { messagesFor, type Messages } from './messages.ts';
import { validDayMonth } from './occasions.ts';
import type { Person } from './types.ts';

const COLS = 'id, name, birth_day AS birthDay, birth_month AS birthMonth, birth_year AS birthYear, relation, tastes, hidden, gift_tracking AS giftTracking';
// SQLite rend 0 ou 1 : on en fait un vrai booléen.
const person = (row: unknown): Person => ({ ...(row as Person), hidden: !!(row as { hidden: number }).hidden, giftTracking: !!(row as { giftTracking: number }).giftTracking });
export const allPeople = (db: DatabaseSync): Person[] => db.prepare(`SELECT ${COLS} FROM people ORDER BY name COLLATE NOCASE`).all().map(person);
export const onePerson = (db: DatabaseSync, id: number): Person | undefined => {
  const row = db.prepare(`SELECT ${COLS} FROM people WHERE id = ?`).get(id);
  return row ? person(row) : undefined;
};

export type PersonDraft = Omit<Person, 'id'>;
type Draft = PersonDraft;

export function insertPerson(db: DatabaseSync, d: Draft, now: number): Person {
  const { lastInsertRowid } = db.prepare('INSERT INTO people (name, birth_day, birth_month, birth_year, relation, tastes, hidden, gift_tracking, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(d.name, d.birthDay, d.birthMonth, d.birthYear, d.relation, d.tastes, d.hidden ? 1 : 0, d.giftTracking ? 1 : 0, now);
  return onePerson(db, Number(lastInsertRowid))!;
}
const intOrNull = (v: unknown): number | null | undefined => (v === null || v === undefined || v === '' ? null : typeof v === 'number' && Number.isInteger(v) ? v : undefined);

/** Fusionne la saisie avec l'existant et vérifie le tout. Renvoie un message d'erreur, ou la personne prête à écrire. */
function draft(b: Record<string, unknown>, before: Draft | undefined, thisYear: number, m: Messages): Draft | string {
  const has = (k: string) => k in b;
  const name = has('name') ? text(b.name, 60) : before?.name ?? null;
  if (!name) return m.personName;
  const day = has('birthDay') ? intOrNull(b.birthDay) : before?.birthDay ?? null;
  const month = has('birthMonth') ? intOrNull(b.birthMonth) : before?.birthMonth ?? null;
  const year = has('birthYear') ? intOrNull(b.birthYear) : before?.birthYear ?? null;
  if (day === undefined || month === undefined || year === undefined) return m.birthInvalid;
  if ((day === null) !== (month === null)) return m.birthTogether;
  if (day !== null && month !== null && !validDayMonth(day, month)) return m.birthUnreal;
  if (year !== null && (year < 1900 || year > thisYear)) return m.birthYear;
  if (year !== null && day === null) return m.birthNeedsDay;
  return {
    name, birthDay: day, birthMonth: month, birthYear: year,
    relation: has('relation') ? text(b.relation, 60) : before?.relation ?? null,
    tastes: has('tastes') ? text(b.tastes, 2000) : before?.tastes ?? null,
    hidden: has('hidden') ? b.hidden === true : before?.hidden ?? false,
    // Suivi par défaut : seule une demande explicite fait une personne « anniversaire seulement ».
    giftTracking: has('giftTracking') ? b.giftTracking !== false : before?.giftTracking ?? true,
  };
}

export function registerPeople(app: Hono, { db, now }: Ctx): void {
  const thisYear = () => new Date(now()).getUTCFullYear();
  const taken = (name: string, except?: number) => {
    const row = db.prepare('SELECT id FROM people WHERE name = ? COLLATE NOCASE').get(name) as { id: number } | undefined;
    return !!row && row.id !== except;
  };

  app.post('/api/people', async (c) => {
    const d = draft(await body(c), undefined, thisYear(), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    if (taken(d.name)) return fail(c, 400, 'doublon', messagesFor(c).taken(d.name));
    return c.json(insertPerson(db, d, now()));
  });

  app.patch('/api/people/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? onePerson(db, id) : undefined;
    if (!before) return fail(c, 404, 'introuvable', messagesFor(c).personGone);
    const d = draft(await body(c), before, thisYear(), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    if (taken(d.name, id)) return fail(c, 400, 'doublon', messagesFor(c).taken(d.name));
    if (d.birthDay === null && db.prepare("SELECT 1 FROM gifts g JOIN gift_people gp ON gp.gift_id = g.id WHERE gp.person_id = ? AND g.occasion = 'birthday' LIMIT 1").get(id)) {
      return fail(c, 400, 'invalide', messagesFor(c).keepBirthday(before.name));
    }
    db.prepare('UPDATE people SET name = ?, birth_day = ?, birth_month = ?, birth_year = ?, relation = ?, tastes = ?, hidden = ?, gift_tracking = ? WHERE id = ?').run(d.name, d.birthDay, d.birthMonth, d.birthYear, d.relation, d.tastes, d.hidden ? 1 : 0, d.giftTracking ? 1 : 0, id);
    return c.json(onePerson(db, id));
  });

  app.delete('/api/people/:id', (c) => {
    const id = Number(c.req.param('id'));
    const p = Number.isInteger(id) ? onePerson(db, id) : undefined;
    if (!p) return fail(c, 404, 'introuvable', messagesFor(c).personGone);
    // Removing someone removes their gifts: not when another account has some for them, received some from them, or is that person.
    const me = viewerOf(c).id;
    const seen = new Set(giftsFor(db, me).map((g) => g.id));
    const linked = (db.prepare('SELECT account_id AS a FROM people WHERE id = ?').get(id) as { a: number | null }).a;
    if (
      (linked !== null && linked !== me)
      || allGifts(db).some((g) => g.personIds.includes(id) && !seen.has(g.id))
      || db.prepare('SELECT 1 FROM received r JOIN received_people rp ON rp.received_id = r.id WHERE rp.person_id = ? AND r.owner_id <> ? LIMIT 1').get(id, me)
    ) return fail(c, 400, 'invalide', messagesFor(c).personOthers(p.name));
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM people WHERE id = ?').run(id);
      // Un cadeau commun survit avec les autres ; un cadeau qui n'a plus personne disparaît.
      db.exec('DELETE FROM gifts WHERE id NOT IN (SELECT gift_id FROM gift_people)');
      db.exec('DELETE FROM received WHERE id NOT IN (SELECT received_id FROM received_people)');
      // The same goes for an occasion of one's own.
      db.exec('DELETE FROM custom_occasions WHERE id NOT IN (SELECT custom_id FROM custom_occasion_people)');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return c.json({ ok: true });
  });
}
