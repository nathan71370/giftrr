// Gifts one received: who gave what, and for which occasion. The other way round of the gift tracking.
import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { body, fail, text, type Ctx } from './app.ts';
import { MESSAGES, messagesFor, type Messages } from './messages.ts';
import { allPeople } from './people.ts';
import { OCCASIONS, type Occasion, type Person, type Received } from './types.ts';

export function allReceived(db: DatabaseSync): Received[] {
  const links = new Map<number, number[]>();
  for (const l of db.prepare('SELECT received_id AS r, person_id AS p FROM received_people ORDER BY person_id').all() as { r: number; p: number }[]) {
    links.set(l.r, [...(links.get(l.r) ?? []), l.p]);
  }
  return (db.prepare('SELECT id, title, occasion, year, note, created_at AS createdAt FROM received ORDER BY year DESC, id DESC').all() as unknown as Omit<Received, 'personIds'>[]).map((r) => ({ ...r, personIds: links.get(r.id) ?? [] }));
}

type Draft = Omit<Received, 'id' | 'createdAt'>;

/** Merges what was typed with what exists and applies every rule. Returns an error message, or the received gift ready to be written. */
export function draftReceived(b: Record<string, unknown>, before: Draft | undefined, people: Person[], thisYear: number, m: Messages = MESSAGES.en): Draft | string {
  const has = (k: string) => k in b;
  const title = has('title') ? text(b.title, 120) : before?.title ?? null;
  if (!title) return m.receivedTitle;

  const rawIds = has('personIds') ? b.personIds : before?.personIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) return m.receivedWho;
  const personIds = [...new Set(rawIds)] as number[];
  if (personIds.length !== rawIds.length) return m.giftTwice;
  if (personIds.some((id) => !people.some((p) => p.id === id))) return m.giftWhoGone;

  const occasion = (has('occasion') ? b.occasion : before?.occasion ?? 'treat') as Occasion;
  if (!OCCASIONS.includes(occasion)) return m.giftOccasion;
  const year = has('year') ? b.year : before?.year ?? thisYear;
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 1950 || year > 2100) return m.giftNeedsYear;

  return { title, personIds, occasion, year, note: has('note') ? text(b.note, 2000) : before?.note ?? null };
}

export function registerReceived(app: Hono, { db, now, today }: Ctx): void {
  const one = (id: number) => allReceived(db).find((x) => x.id === id);
  const thisYear = () => Number(today().slice(0, 4));
  const write = (d: Draft, id?: number): number => {
    db.exec('BEGIN');
    try {
      let rid = id;
      if (rid === undefined) {
        rid = Number(db.prepare('INSERT INTO received (title, occasion, year, note, created_at) VALUES (?, ?, ?, ?, ?)').run(d.title, d.occasion, d.year, d.note, now()).lastInsertRowid);
      } else {
        db.prepare('UPDATE received SET title = ?, occasion = ?, year = ?, note = ? WHERE id = ?').run(d.title, d.occasion, d.year, d.note, rid);
        db.prepare('DELETE FROM received_people WHERE received_id = ?').run(rid);
      }
      const link = db.prepare('INSERT INTO received_people (received_id, person_id) VALUES (?, ?)');
      for (const p of d.personIds) link.run(rid, p);
      db.exec('COMMIT');
      return rid;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  app.post('/api/received', async (c) => {
    const d = draftReceived(await body(c), undefined, allPeople(db), thisYear(), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    return c.json(one(write(d)));
  });

  app.patch('/api/received/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? one(id) : undefined;
    if (!before) return fail(c, 404, 'introuvable', messagesFor(c).receivedGone);
    const d = draftReceived(await body(c), before, allPeople(db), thisYear(), messagesFor(c));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    write(d, id);
    return c.json(one(id));
  });

  app.delete('/api/received/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || !one(id)) return fail(c, 404, 'introuvable', messagesFor(c).receivedGone);
    db.prepare('DELETE FROM received WHERE id = ?').run(id);
    return c.json({ ok: true });
  });
}
