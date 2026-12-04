import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { body, fail, text, type Ctx } from './app.ts';
import { isGiven, validDate } from './occasions.ts';
import { allPeople } from './people.ts';
import { OCCASIONS, type Gift, type Occasion, type Person } from './types.ts';

const COLS = 'id, title, status, occasion, year, date, price, place, note, rating, created_at AS createdAt';
type Row = Omit<Gift, 'personIds'>;

export function allGifts(db: DatabaseSync): Gift[] {
  const links = new Map<number, number[]>();
  for (const l of db.prepare('SELECT gift_id AS g, person_id AS p FROM gift_people ORDER BY person_id').all() as { g: number; p: number }[]) {
    links.set(l.g, [...(links.get(l.g) ?? []), l.p]);
  }
  return (db.prepare(`SELECT ${COLS} FROM gifts ORDER BY id`).all() as unknown as Row[]).map((r) => ({ ...r, personIds: links.get(r.id) ?? [] }));
}
export const oneGift = (db: DatabaseSync, id: number): Gift | undefined => allGifts(db).find((g) => g.id === id);

type Draft = Omit<Gift, 'id' | 'createdAt'>;

/** Fusionne la saisie avec l'existant et applique toutes les règles. Renvoie un message d'erreur, ou le cadeau prêt à écrire. */
export function draftGift(b: Record<string, unknown>, before: Draft | undefined, people: Person[], today: string): Draft | string {
  const has = (k: string) => k in b;
  const title = has('title') ? text(b.title, 120) : before?.title ?? null;
  if (!title) return 'Donne un nom à ce cadeau.';

  const rawIds = has('personIds') ? b.personIds : before?.personIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) return 'Choisis au moins une personne.';
  const personIds = [...new Set(rawIds)] as number[];
  if (personIds.length !== rawIds.length) return 'La même personne est choisie deux fois.';
  const who = personIds.map((id) => people.find((p) => p.id === id));
  if (who.some((p) => !p)) return 'Une des personnes choisies n’existe plus.';

  const status = has('status') ? b.status : before?.status ?? 'idea';
  if (status !== 'idea' && status !== 'bought') return 'Ce cadeau est une idée ou un achat.';
  const rawOccasion = has('occasion') ? b.occasion : before?.occasion ?? null;
  const occasion = rawOccasion === null || rawOccasion === '' ? null : (rawOccasion as Occasion);
  if (occasion !== null && !OCCASIONS.includes(occasion)) return 'Cette occasion n’existe pas.';
  if (status === 'bought' && !occasion) return 'Pour un cadeau acheté, choisis l’occasion.';

  let year = has('year') ? b.year : before?.year ?? null;
  let date = has('date') ? b.date : before?.date ?? null;
  if (occasion === null) { year = null; date = null; }
  else if (occasion === 'treat') {
    if (!validDate(date)) return 'Pour un plaisir d’offrir, indique la date.';
    // La date fait foi : l'année en découle.
    year = Number(date.slice(0, 4));
  } else {
    date = null;
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 2000 || year > 2100) return 'Indique l’année de l’occasion.';
  }
  if (occasion === 'birthday') {
    if (personIds.length > 1) return 'Un cadeau d’anniversaire est pour une seule personne.';
    if (!who[0]!.birthDay) return `Renseigne d’abord la date de naissance de ${who[0]!.name}.`;
  }

  const price = has('price') ? b.price : before?.price ?? null;
  if (price !== null && (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 1_000_000)) return 'Le prix n’est pas valide.';

  const out: Draft = {
    title, personIds, status, occasion, year: year as number | null, date: date as string | null,
    price: price === null ? null : Math.round((price as number) * 100) / 100,
    place: has('place') ? text(b.place, 300) : before?.place ?? null,
    note: has('note') ? text(b.note, 2000) : before?.note ?? null,
    rating: null,
  };
  const given = isGiven({ ...out, id: 0, createdAt: 0 }, people, today);
  if (has('rating') && b.rating !== null) {
    const r = b.rating;
    if (typeof r !== 'number' || r < 0 || r > 10 || !Number.isInteger(r * 2)) return 'La note va de 0 à 10, par demi-points.';
    if (!given) return 'Tu pourras noter ce cadeau une fois offert.';
    out.rating = r;
  } else if (!has('rating') && given) {
    out.rating = before?.rating ?? null;
  }
  // Un cadeau qui n'est plus « offert » perd sa note.
  return out;
}

export function registerGifts(app: Hono, { db, now, today }: Ctx): void {
  const write = (d: Draft, id?: number): number => {
    db.exec('BEGIN');
    try {
      let giftId = id;
      if (giftId === undefined) {
        giftId = Number(db.prepare('INSERT INTO gifts (title, status, occasion, year, date, price, place, note, rating, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(d.title, d.status, d.occasion, d.year, d.date, d.price, d.place, d.note, d.rating, now()).lastInsertRowid);
      } else {
        db.prepare('UPDATE gifts SET title = ?, status = ?, occasion = ?, year = ?, date = ?, price = ?, place = ?, note = ?, rating = ? WHERE id = ?').run(d.title, d.status, d.occasion, d.year, d.date, d.price, d.place, d.note, d.rating, giftId);
        db.prepare('DELETE FROM gift_people WHERE gift_id = ?').run(giftId);
      }
      const link = db.prepare('INSERT INTO gift_people (gift_id, person_id) VALUES (?, ?)');
      for (const p of d.personIds) link.run(giftId, p);
      db.exec('COMMIT');
      return giftId;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  app.post('/api/gifts', async (c) => {
    const d = draftGift(await body(c), undefined, allPeople(db), today());
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    return c.json(oneGift(db, write(d)));
  });

  app.patch('/api/gifts/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? oneGift(db, id) : undefined;
    if (!before) return fail(c, 404, 'introuvable', 'Ce cadeau n’existe plus.');
    const d = draftGift(await body(c), before, allPeople(db), today());
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    write(d, id);
    return c.json(oneGift(db, id));
  });

  app.delete('/api/gifts/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || !oneGift(db, id)) return fail(c, 404, 'introuvable', 'Ce cadeau n’existe plus.');
    db.prepare('DELETE FROM gifts WHERE id = ?').run(id);
    return c.json({ ok: true });
  });
}
