// Occasions of one's own: they come back every year for one or several people, like Christmas does for everyone.
import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { body, fail, text, type Ctx } from './app.ts';
import { MESSAGES, messagesFor, type Messages } from './messages.ts';
import { customDateIn, validDayMonth } from './occasions.ts';
import { allPeople } from './people.ts';
import type { CustomOccasion, Person } from './types.ts';

export function allCustoms(db: DatabaseSync): CustomOccasion[] {
  const links = new Map<number, number[]>();
  for (const l of db.prepare('SELECT custom_id AS c, person_id AS p FROM custom_occasion_people ORDER BY person_id').all() as { c: number; p: number }[]) {
    links.set(l.c, [...(links.get(l.c) ?? []), l.p]);
  }
  return (db.prepare('SELECT id, name, month, day, week, weekday FROM custom_occasions ORDER BY id').all() as unknown as Omit<CustomOccasion, 'personIds'>[]).map((r) => ({ ...r, personIds: links.get(r.id) ?? [] }));
}

type Draft = Omit<CustomOccasion, 'id'>;
const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Merges what was typed with what exists and applies every rule. Returns an error message, or the occasion ready to be written. */
export function draftCustom(b: Record<string, unknown>, before: Draft | undefined, people: Person[], m: Messages = MESSAGES.en): Draft | string {
  const has = (k: string) => k in b;
  const name = has('name') ? text(b.name, 60) : before?.name ?? null;
  if (!name) return m.customName;

  const month = has('month') ? b.month : before?.month;
  const day = (has('day') ? b.day : before?.day) ?? null;
  const week = (has('week') ? b.week : before?.week) ?? null;
  const weekday = (has('weekday') ? b.weekday : before?.weekday) ?? null;
  if (!whole(month, 1, 12)) return m.customDate;
  // Either a fixed day of the month, or the n-th weekday of the month (5 = the last one): never both.
  if (day !== null) {
    if (week !== null || weekday !== null || !whole(day, 1, 31) || !validDayMonth(day, month)) return m.customDate;
  } else if (!whole(week, 1, 5) || !whole(weekday, 0, 6)) return m.customDate;

  const rawIds = has('personIds') ? b.personIds : before?.personIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) return m.giftWho;
  const personIds = [...new Set(rawIds)] as number[];
  const who = personIds.map((id) => people.find((p) => p.id === id));
  if (who.some((p) => !p)) return m.giftWhoGone;
  // Nobody "birthday only" joins an occasion; someone who was already in it stays.
  const birthdayOnly = who.find((p) => !p!.giftTracking && !before?.personIds.includes(p!.id));
  if (birthdayOnly) return m.giftNoTracking(birthdayOnly.name);

  return { name, month, day: day as number | null, week: week as number | null, weekday: weekday as number | null, personIds };
}

export function registerCustoms(app: Hono, { db, now, today }: Ctx): void {
  const one = (id: number) => allCustoms(db).find((x) => x.id === id);
  const write = (d: Draft, id?: number): number => {
    db.exec('BEGIN');
    try {
      let customId = id;
      if (customId === undefined) {
        customId = Number(db.prepare('INSERT INTO custom_occasions (name, month, day, week, weekday, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(d.name, d.month, d.day, d.week, d.weekday, now()).lastInsertRowid);
      } else {
        db.prepare('UPDATE custom_occasions SET name = ?, month = ?, day = ?, week = ?, weekday = ? WHERE id = ?').run(d.name, d.month, d.day, d.week, d.weekday, customId);
        db.prepare('DELETE FROM custom_occasion_people WHERE custom_id = ?').run(customId);
        // Gifts not given yet follow the occasion to its new day; the ones already given keep the day they were given on.
        const move = db.prepare('UPDATE gifts SET date = ? WHERE id = ?');
        for (const g of db.prepare('SELECT id, year FROM gifts WHERE custom_id = ? AND date >= ?').all(customId, today()) as { id: number; year: number }[]) {
          move.run(customDateIn(d, g.year), g.id);
        }
      }
      const link = db.prepare('INSERT INTO custom_occasion_people (custom_id, person_id) VALUES (?, ?)');
      for (const p of d.personIds) link.run(customId, p);
      db.exec('COMMIT');
      return customId;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  app.post('/api/occasions', async (c) => {
    const d = draftCustom(await body(c), undefined, allPeople(db), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    return c.json(one(write(d)));
  });

  app.patch('/api/occasions/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? one(id) : undefined;
    if (!before) return fail(c, 404, 'introuvable', messagesFor(c).customGone);
    const d = draftCustom(await body(c), before, allPeople(db), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    write(d, id);
    return c.json(one(id));
  });

  // Its gifts stay: they become plain "just because" gifts on the day they had.
  app.delete('/api/occasions/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || !one(id)) return fail(c, 404, 'introuvable', messagesFor(c).customGone);
    db.prepare('DELETE FROM custom_occasions WHERE id = ?').run(id);
    return c.json({ ok: true });
  });
}
