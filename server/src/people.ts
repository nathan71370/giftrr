import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { body, fail, text, type Ctx } from './app.ts';
import { validDayMonth } from './occasions.ts';
import type { Person } from './types.ts';

const COLS = 'id, name, birth_day AS birthDay, birth_month AS birthMonth, birth_year AS birthYear, relation, tastes';
export const allPeople = (db: DatabaseSync): Person[] => db.prepare(`SELECT ${COLS} FROM people ORDER BY name COLLATE NOCASE`).all() as unknown as Person[];
export const onePerson = (db: DatabaseSync, id: number): Person | undefined => db.prepare(`SELECT ${COLS} FROM people WHERE id = ?`).get(id) as unknown as Person | undefined;

type Draft = Omit<Person, 'id'>;
const intOrNull = (v: unknown): number | null | undefined => (v === null || v === undefined || v === '' ? null : typeof v === 'number' && Number.isInteger(v) ? v : undefined);

/** Fusionne la saisie avec l'existant et vérifie le tout. Renvoie un message d'erreur, ou la personne prête à écrire. */
function draft(b: Record<string, unknown>, before: Draft | undefined, thisYear: number): Draft | string {
  const has = (k: string) => k in b;
  const name = has('name') ? text(b.name, 60) : before?.name ?? null;
  if (!name) return 'Donne un prénom à cette personne.';
  const day = has('birthDay') ? intOrNull(b.birthDay) : before?.birthDay ?? null;
  const month = has('birthMonth') ? intOrNull(b.birthMonth) : before?.birthMonth ?? null;
  const year = has('birthYear') ? intOrNull(b.birthYear) : before?.birthYear ?? null;
  if (day === undefined || month === undefined || year === undefined) return 'La date de naissance n’est pas valide.';
  if ((day === null) !== (month === null)) return 'Indique le jour et le mois de naissance ensemble.';
  if (day !== null && month !== null && !validDayMonth(day, month)) return 'Cette date de naissance n’existe pas.';
  if (year !== null && (year < 1900 || year > thisYear)) return 'L’année de naissance n’est pas valide.';
  if (year !== null && day === null) return 'Indique aussi le jour et le mois de naissance.';
  return {
    name, birthDay: day, birthMonth: month, birthYear: year,
    relation: has('relation') ? text(b.relation, 60) : before?.relation ?? null,
    tastes: has('tastes') ? text(b.tastes, 2000) : before?.tastes ?? null,
  };
}

export function registerPeople(app: Hono, { db, now }: Ctx): void {
  const thisYear = () => new Date(now()).getUTCFullYear();
  const taken = (name: string, except?: number) => {
    const row = db.prepare('SELECT id FROM people WHERE name = ? COLLATE NOCASE').get(name) as { id: number } | undefined;
    return !!row && row.id !== except;
  };

  app.post('/api/people', async (c) => {
    const d = draft(await body(c), undefined, thisYear());
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    if (taken(d.name)) return fail(c, 400, 'doublon', `${d.name} est déjà dans la liste.`);
    const { lastInsertRowid } = db.prepare('INSERT INTO people (name, birth_day, birth_month, birth_year, relation, tastes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(d.name, d.birthDay, d.birthMonth, d.birthYear, d.relation, d.tastes, now());
    return c.json(onePerson(db, Number(lastInsertRowid)));
  });

  app.patch('/api/people/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? onePerson(db, id) : undefined;
    if (!before) return fail(c, 404, 'introuvable', 'Cette personne n’existe plus.');
    const d = draft(await body(c), before, thisYear());
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    if (taken(d.name, id)) return fail(c, 400, 'doublon', `${d.name} est déjà dans la liste.`);
    if (d.birthDay === null && db.prepare("SELECT 1 FROM gifts g JOIN gift_people gp ON gp.gift_id = g.id WHERE gp.person_id = ? AND g.occasion = 'birthday' LIMIT 1").get(id)) {
      return fail(c, 400, 'invalide', `${before.name} a des cadeaux d’anniversaire : garde sa date de naissance.`);
    }
    db.prepare('UPDATE people SET name = ?, birth_day = ?, birth_month = ?, birth_year = ?, relation = ?, tastes = ? WHERE id = ?').run(d.name, d.birthDay, d.birthMonth, d.birthYear, d.relation, d.tastes, id);
    return c.json(onePerson(db, id));
  });

  app.delete('/api/people/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || !onePerson(db, id)) return fail(c, 404, 'introuvable', 'Cette personne n’existe plus.');
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM people WHERE id = ?').run(id);
      // Un cadeau commun survit avec les autres ; un cadeau qui n'a plus personne disparaît.
      db.exec('DELETE FROM gifts WHERE id NOT IN (SELECT gift_id FROM gift_people)');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return c.json({ ok: true });
  });
}
