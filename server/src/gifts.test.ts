import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, rig, type Rig } from './apptest.ts';

async function family(): Promise<Rig> {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996 }); // 1
  await r.post('/api/people', { name: 'Tonton' }); // 2, sans date de naissance
  await r.post('/api/people', { name: 'Maman', birthDay: 3, birthMonth: 6 }); // 3
  return r;
}
const bad = async (r: Rig, gift: unknown, pattern: RegExp) => {
  const res = await r.post('/api/gifts', gift);
  assert.equal(res.status, 400, JSON.stringify(res.body));
  assert.match(res.body.message, pattern);
};

test('une idée tient en un titre et une personne', async () => {
  const r = await family();
  const res = await r.post('/api/gifts', { title: ' Théière en fonte ', personIds: [1] });
  assert.equal(res.status, 200);
  assert.deepEqual({ ...res.body, createdAt: 0 }, { id: 1, personIds: [1], title: 'Théière en fonte', status: 'idea', occasion: null, year: null, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, ownerId: 0, withIds: [], createdAt: 0 });
});

test('règles de saisie', async () => {
  const r = await family();
  await bad(r, { personIds: [1] }, /nom/);
  await bad(r, { title: 'X', personIds: [] }, /au moins une personne/);
  await bad(r, { title: 'X', personIds: [1, 1] }, /deux fois/);
  await bad(r, { title: 'X', personIds: [1, 42] }, /n’existe plus/);
  await bad(r, { title: 'X', personIds: [1], status: 'bought' }, /occasion/);
  await bad(r, { title: 'X', personIds: [1], occasion: 'paques', year: 2026 }, /occasion/);
  await bad(r, { title: 'X', personIds: [1], status: 'bought', occasion: 'christmas' }, /année/);
  await bad(r, { title: 'X', personIds: [1], status: 'bought', occasion: 'christmas', year: 1850 }, /année/);
  await bad(r, { title: 'X', personIds: [1], status: 'bought', occasion: 'treat', year: 2026 }, /date/);
  await bad(r, { title: 'X', personIds: [1], status: 'bought', occasion: 'treat', date: '2026-02-30' }, /date/);
  await bad(r, { title: 'X', personIds: [1, 3], status: 'bought', occasion: 'birthday', year: 2027 }, /une seule personne/);
  await bad(r, { title: 'X', personIds: [2], status: 'bought', occasion: 'birthday', year: 2027 }, /date de naissance de Tonton/);
  await bad(r, { title: 'X', personIds: [1], price: -1 }, /prix/);
  await bad(r, { title: 'X', personIds: [1], price: '12' }, /prix/);
});

test('cas acceptés : prix arrondi au centime, plaisir d’offrir daté, date ignorée hors plaisir d’offrir', async () => {
  const r = await family();
  const treat = await r.post('/api/gifts', { title: 'Fleurs', personIds: [1], status: 'bought', occasion: 'treat', date: '2026-11-20', price: 12.499 });
  assert.equal(treat.status, 200);
  assert.deepEqual([treat.body.year, treat.body.date, treat.body.price], [2026, '2026-11-20', 12.5]);
  const noel = await r.post('/api/gifts', { title: 'Week-end', personIds: [1, 2], status: 'bought', occasion: 'christmas', year: 2026, date: '2026-01-01', price: 0 });
  assert.deepEqual([noel.body.date, noel.body.personIds, noel.body.price], [null, [1, 2], 0]);
  const anniv = await r.post('/api/gifts', { title: 'Sac', personIds: [1], status: 'bought', occasion: 'birthday', year: 2027 });
  assert.equal(anniv.status, 200);
});

test('noter : seulement une fois offert, par demi-points', async () => {
  const r = await family();
  await r.post('/api/gifts', { title: 'Week-end', personIds: [1], status: 'bought', occasion: 'christmas', year: 2026 });
  let res = await r.patch('/api/gifts/1', { rating: 8 });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /une fois offert/);
  r.advance(21 * DAY); // 25 décembre
  assert.equal((await r.patch('/api/gifts/1', { rating: 8.3 })).status, 400);
  assert.equal((await r.patch('/api/gifts/1', { rating: 11 })).status, 400);
  res = await r.patch('/api/gifts/1', { rating: 8.5 });
  assert.equal(res.body.rating, 8.5);
  // un autre champ modifié ne touche pas à la note
  assert.equal((await r.patch('/api/gifts/1', { note: 'Elle a adoré' })).body.rating, 8.5);
  // repoussé à l'an prochain : plus offert, la note tombe
  assert.equal((await r.patch('/api/gifts/1', { year: 2027 })).body.rating, null);
  assert.equal((await r.patch('/api/gifts/1', { year: 2026, rating: 7 })).body.rating, 7);
  assert.equal((await r.patch('/api/gifts/1', { rating: null })).body.rating, null);
});

test('une idée devient un achat ; modifier et supprimer', async () => {
  const r = await family();
  await r.post('/api/gifts', { title: 'Théière', personIds: [1] });
  assert.equal((await r.patch('/api/gifts/1', { status: 'bought' })).status, 400);
  const res = await r.patch('/api/gifts/1', { status: 'bought', occasion: 'christmas', year: 2026, price: 45, place: 'Palais des Thés' });
  assert.deepEqual([res.body.status, res.body.occasion, res.body.year, res.body.price, res.body.place], ['bought', 'christmas', 2026, 45, 'Palais des Thés']);
  assert.equal((await r.patch('/api/gifts/1', { personIds: [1, 3] })).body.personIds.length, 2);
  assert.equal((await r.patch('/api/gifts/9', { title: 'X' })).status, 404);
  assert.equal((await r.del('/api/gifts/1')).status, 200);
  assert.equal((await r.del('/api/gifts/1')).status, 404);
  assert.deepEqual((await r.get('/api/state')).body.gifts, []);
});

test('link: a web address, tidied; kept when another field changes, removed with null', async () => {
  const r = await family();
  const res = await r.post('/api/gifts', { title: 'Théière', personIds: [1], link: '  www.boutique.example/theiere?ref=1 ' });
  assert.equal(res.body.link, 'https://www.boutique.example/theiere?ref=1');
  assert.equal((await r.patch('/api/gifts/1', { price: 45 })).body.link, 'https://www.boutique.example/theiere?ref=1');
  assert.equal((await r.patch('/api/gifts/1', { link: 'http://autre.example/x' })).body.link, 'http://autre.example/x');
  for (const bad of ['javascript:alert(1)', 'ftp://fichiers.example/x', 'pas une adresse', 'magasin', 12]) {
    const refused = await r.patch('/api/gifts/1', { link: bad });
    assert.equal(refused.status, 400, String(bad));
    assert.match(refused.body.message, /adresse web/);
  }
  assert.equal((await r.get('/api/state')).body.gifts[0].link, 'http://autre.example/x');
  assert.equal((await r.patch('/api/gifts/1', { link: null })).body.link, null);
  assert.equal((await r.patch('/api/gifts/1', { link: '' })).body.link, null);
});

test('a database from before the link gets the column, and an address noted as the place becomes the link', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { openDb } = await import('./db.ts');
  const { allGifts } = await import('./gifts.ts');
  const path = join(mkdtempSync(join(tmpdir(), 'giftrr-')), 'giftrr.db');
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, status TEXT NOT NULL, occasion TEXT, year INTEGER, date TEXT, price REAL, place TEXT, note TEXT, rating REAL, created_at INTEGER NOT NULL);
    INSERT INTO gifts (title, status, place, created_at) VALUES ('Sac', 'idea', 'https://boutique.example/sac', 0), ('Livre', 'idea', 'Librairie du coin', 0), ('Thé', 'idea', NULL, 0), ('Jeu', 'idea', 'https://jeux.example ou en magasin', 0);`);
  old.close();
  let db = openDb(path);
  const read = () => allGifts(db).map((g) => [g.title, g.place, g.link]);
  const expected = [['Sac', null, 'https://boutique.example/sac'], ['Livre', 'Librairie du coin', null], ['Thé', null, null], ['Jeu', 'https://jeux.example ou en magasin', null]];
  assert.deepEqual(read(), expected);
  db.close();
  // Opening it again changes nothing.
  db = openDb(path);
  assert.deepEqual(read(), expected);
  db.close();
});
