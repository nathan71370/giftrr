import type { Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { body, fail, text, type Ctx } from './app.ts';
import { allAccounts, personOf, viewerOf } from './accounts.ts';
import { allCustoms } from './customs.ts';
import { MESSAGES, messagesFor, type Messages } from './messages.ts';
import { customDateIn, isGiven, validDate } from './occasions.ts';
import { allPeople } from './people.ts';
import { cleanLink, OCCASIONS, type CustomOccasion, type Gift, type Occasion, type Person } from './types.ts';

const COLS = 'id, title, status, occasion, year, date, price, place, link, note, rating, custom_id AS customId, owner_id AS ownerId, created_at AS createdAt';
type Row = Omit<Gift, 'personIds' | 'withIds'>;

export function allGifts(db: DatabaseSync): Gift[] {
  const links = new Map<number, number[]>();
  for (const l of db.prepare('SELECT gift_id AS g, person_id AS p FROM gift_people ORDER BY person_id').all() as { g: number; p: number }[]) {
    links.set(l.g, [...(links.get(l.g) ?? []), l.p]);
  }
  const shared = new Map<number, number[]>();
  for (const l of db.prepare('SELECT gift_id AS g, account_id AS a FROM gift_accounts ORDER BY account_id').all() as { g: number; a: number }[]) {
    shared.set(l.g, [...(shared.get(l.g) ?? []), l.a]);
  }
  return (db.prepare(`SELECT ${COLS} FROM gifts ORDER BY id`).all() as unknown as Row[]).map((r) => ({ ...r, personIds: links.get(r.id) ?? [], withIds: shared.get(r.id) ?? [] }));
}
export const oneGift = (db: DatabaseSync, id: number): Gift | undefined => allGifts(db).find((g) => g.id === id);

/**
 * The gifts an account sees: the ones it noted and the ones made with it, never a gift for the person
 * that account is in the list.
 */
export function giftsFor(db: DatabaseSync, me: number): Gift[] {
  const self = personOf(db, me);
  return allGifts(db).filter((g) => (g.ownerId === me || g.withIds.includes(me)) && (self === null || !g.personIds.includes(self)));
}
export const giftFor = (db: DatabaseSync, id: number, me: number): Gift | undefined => giftsFor(db, me).find((g) => g.id === id);

/** Who writes a gift: the account, and the other accounts a gift can be made with. */
export type Writer = { me: number; others: number[] };
export const SOLO: Writer = { me: 0, others: [] };

type Draft = Omit<Gift, 'id' | 'createdAt'>;

/** Fusionne la saisie avec l'existant et applique toutes les règles. Renvoie un message d'erreur, ou le cadeau prêt à écrire. */
export function draftGift(b: Record<string, unknown>, before: Draft | undefined, people: Person[], today: string, m: Messages = MESSAGES.en, customs: CustomOccasion[] = [], writer: Writer = SOLO): Draft | string {
  const has = (k: string) => k in b;
  const title = has('title') ? text(b.title, 120) : before?.title ?? null;
  if (!title) return m.giftTitle;

  const rawIds = has('personIds') ? b.personIds : before?.personIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) return m.giftWho;
  const personIds = [...new Set(rawIds)] as number[];
  if (personIds.length !== rawIds.length) return m.giftTwice;
  const who = personIds.map((id) => people.find((p) => p.id === id));
  if (who.some((p) => !p)) return m.giftWhoGone;
  // Pas de nouveau cadeau pour une personne « anniversaire seulement » ; ceux qu'elle avait déjà restent modifiables.
  const birthdayOnly = who.find((p) => !p!.giftTracking && !before?.personIds.includes(p!.id));
  if (birthdayOnly) return m.giftNoTracking(birthdayOnly.name);

  const status = has('status') ? b.status : before?.status ?? 'idea';
  if (status !== 'idea' && status !== 'bought') return m.giftStatus;
  // An occasion of one's own: choosing another occasion without naming one leaves it.
  const customId = (has('customId') ? b.customId ?? null : has('occasion') ? null : before?.customId ?? null) as number | null;
  const custom = customId === null ? undefined : customs.find((x) => x.id === customId);
  if (customId !== null && !custom) return m.giftOccasion;
  const rawOccasion = custom ? 'treat' : has('occasion') ? b.occasion : before?.occasion ?? null;
  const occasion = rawOccasion === null || rawOccasion === '' ? null : (rawOccasion as Occasion);
  if (occasion !== null && !OCCASIONS.includes(occasion)) return m.giftOccasion;
  if (status === 'bought' && !occasion) return m.giftNeedsOccasion;

  let year = has('year') ? b.year : before?.year ?? null;
  let date = has('date') ? b.date : before?.date ?? null;
  if (occasion === null) { year = null; date = null; }
  else if (custom) {
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 2000 || year > 2100) return m.giftNeedsYear;
    // A gift that stays on the same occasion keeps the people it had; a new one is for people of the occasion.
    const kept = before?.customId === custom.id ? before.personIds : [];
    const outsider = who.find((p) => !custom.personIds.includes(p!.id) && !kept.includes(p!.id));
    if (outsider) return m.customNotFor(outsider.name, custom.name);
    // The day the occasion falls on that year; an untouched gift keeps the date it was given on.
    date = before?.customId === custom.id && before.year === year && before.date ? before.date : customDateIn(custom, year);
  } else if (occasion === 'treat') {
    if (!validDate(date)) return m.giftNeedsDate;
    // La date fait foi : l'année en découle.
    year = Number(date.slice(0, 4));
  } else {
    date = null;
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 2000 || year > 2100) return m.giftNeedsYear;
  }
  if (occasion === 'birthday') {
    if (personIds.length > 1) return m.birthdayOne;
    if (!who[0]!.birthDay) return m.birthdayNeedsDate(who[0]!.name);
  }

  const price = has('price') ? b.price : before?.price ?? null;
  if (price !== null && (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 1_000_000)) return m.price;

  const link = has('link') ? cleanLink(b.link) : before?.link ?? null;
  if (link === undefined) return m.giftLink;

  // Only the account that noted a gift chooses who it is made with; the others leave that as it is.
  const ownerId = before?.ownerId ?? writer.me;
  let withIds = before?.withIds ?? [];
  if (has('withIds') && ownerId === writer.me) {
    if (!Array.isArray(b.withIds) || b.withIds.some((id) => !writer.others.includes(id as number))) return m.giftWith;
    withIds = [...new Set(b.withIds as number[])].sort((x, y) => x - y);
  }

  const out: Draft = {
    ownerId, withIds,
    title, personIds, status, occasion, year: year as number | null, date: date as string | null,
    price: price === null ? null : Math.round((price as number) * 100) / 100,
    place: has('place') ? text(b.place, 300) : before?.place ?? null,
    link,
    note: has('note') ? text(b.note, 2000) : before?.note ?? null,
    rating: null,
    customId,
  };
  const given = isGiven({ ...out, id: 0, createdAt: 0 }, people, today);
  if (has('rating') && b.rating !== null) {
    const r = b.rating;
    if (typeof r !== 'number' || r < 0 || r > 10 || !Number.isInteger(r * 2)) return m.rating;
    if (!given) return m.ratingLater;
    out.rating = r;
  } else if (!has('rating') && given) {
    out.rating = before?.rating ?? null;
  }
  // Un cadeau qui n'est plus « offert » perd sa note.
  return out;
}

/** Écrit un cadeau vérifié par `draftGift` (création sans `id`) et renvoie son identifiant. */
export function writeGift(db: DatabaseSync, d: Draft, now: number, id?: number): number {
  db.exec('BEGIN');
  try {
    let giftId = id;
    if (giftId === undefined) {
      giftId = Number(db.prepare('INSERT INTO gifts (title, status, occasion, year, date, price, place, link, note, rating, custom_id, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(d.title, d.status, d.occasion, d.year, d.date, d.price, d.place, d.link, d.note, d.rating, d.customId, d.ownerId, now).lastInsertRowid);
    } else {
      db.prepare('UPDATE gifts SET title = ?, status = ?, occasion = ?, year = ?, date = ?, price = ?, place = ?, link = ?, note = ?, rating = ?, custom_id = ? WHERE id = ?').run(d.title, d.status, d.occasion, d.year, d.date, d.price, d.place, d.link, d.note, d.rating, d.customId, giftId);
      db.prepare('DELETE FROM gift_people WHERE gift_id = ?').run(giftId);
      db.prepare('DELETE FROM gift_accounts WHERE gift_id = ?').run(giftId);
    }
    const share = db.prepare('INSERT INTO gift_accounts (gift_id, account_id) VALUES (?, ?)');
    for (const a of d.withIds) share.run(giftId, a);
    const link = db.prepare('INSERT INTO gift_people (gift_id, person_id) VALUES (?, ?)');
    for (const p of d.personIds) link.run(giftId, p);
    db.exec('COMMIT');
    return giftId;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function registerGifts(app: Hono, { db, now, today }: Ctx): void {
  const write = (d: Draft, id?: number): number => writeGift(db, d, now(), id);
  const writer = (me: number): Writer => ({ me, others: allAccounts(db).map((a) => a.id).filter((id) => id !== me) });

  app.post('/api/gifts', async (c) => {
    const me = viewerOf(c).id;
    const d = draftGift(await body(c), undefined, allPeople(db), today(), messagesFor(c), allCustoms(db), writer(me));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    return c.json(oneGift(db, write(d)));
  });

  // A gift one does not see does not exist: not found.
  app.patch('/api/gifts/:id', async (c) => {
    const me = viewerOf(c).id;
    const id = Number(c.req.param('id'));
    const before = Number.isInteger(id) ? giftFor(db, id, me) : undefined;
    if (!before) return fail(c, 404, 'introuvable', messagesFor(c).giftGone);
    const d = draftGift(await body(c), before, allPeople(db), today(), messagesFor(c), allCustoms(db), writer(me));
    if (typeof d === 'string') return fail(c, 400, 'invalide', d);
    write(d, id);
    return c.json(oneGift(db, id));
  });

  app.delete('/api/gifts/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || !giftFor(db, id, viewerOf(c).id)) return fail(c, 404, 'introuvable', messagesFor(c).giftGone);
    db.prepare('DELETE FROM gifts WHERE id = ?').run(id);
    return c.json({ ok: true });
  });
}
