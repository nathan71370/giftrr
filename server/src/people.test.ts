import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig } from './apptest.ts';

test('créer une personne : prénom obligatoire, unique sans tenir compte de la casse', async () => {
  const r = rig();
  assert.equal((await r.post('/api/people', { name: '  ' })).status, 400);
  const a = await r.post('/api/people', { name: ' Camille ', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé, randonnée' });
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { id: 1, name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé, randonnée', hidden: false, giftTracking: true });
  const dup = await r.post('/api/people', { name: 'camille' });
  assert.equal(dup.status, 400);
  assert.match(dup.body.message, /déjà/);
});

test('date de naissance : jour et mois ensemble, date réelle, 29 février accepté', async () => {
  const r = rig();
  assert.equal((await r.post('/api/people', { name: 'A', birthDay: 12 })).status, 400);
  assert.equal((await r.post('/api/people', { name: 'A', birthDay: 31, birthMonth: 2 })).status, 400);
  assert.equal((await r.post('/api/people', { name: 'A', birthYear: 1990 })).status, 400);
  assert.equal((await r.post('/api/people', { name: 'A', birthDay: 12, birthMonth: 1, birthYear: 2090 })).status, 400);
  assert.equal((await r.post('/api/people', { name: 'A', birthDay: 29, birthMonth: 2 })).status, 200);
  assert.equal((await r.post('/api/people', { name: 'B' })).status, 200);
});

test('modifier : seuls les champs envoyés changent ; inconnu → 404', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1, tastes: 'thé' });
  const res = await r.patch('/api/people/1', { tastes: 'café' });
  assert.equal(res.body.tastes, 'café');
  assert.equal(res.body.birthDay, 12);
  assert.equal((await r.patch('/api/people/1', { tastes: '' })).body.tastes, null);
  assert.equal((await r.patch('/api/people/99', { name: 'X' })).status, 404);
  assert.equal((await r.del('/api/people/99')).status, 404);
});

test('on ne retire pas la date de naissance de quelqu’un qui a un cadeau d’anniversaire', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1 });
  await r.post('/api/gifts', { title: 'Sac', personIds: [1], status: 'bought', occasion: 'birthday', year: 2027 });
  assert.equal((await r.patch('/api/people/1', { birthDay: null, birthMonth: null })).status, 400);
  assert.equal((await r.patch('/api/people/1', { birthDay: 13, birthMonth: 1 })).status, 200);
});

test('supprimer une personne : le cadeau commun survit avec l’autre, puis disparaît avec elle', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Papa' });
  await r.post('/api/people', { name: 'Maman' });
  await r.post('/api/gifts', { title: 'Week-end', personIds: [1, 2], status: 'bought', occasion: 'christmas', year: 2026, price: 300 });
  await r.post('/api/gifts', { title: 'Livre', personIds: [1], status: 'idea' });
  assert.equal((await r.del('/api/people/1')).status, 200);
  let state = (await r.get('/api/state')).body;
  assert.deepEqual(state.gifts.map((g: any) => [g.title, g.personIds]), [['Week-end', [2]]]);
  await r.del('/api/people/2');
  state = (await r.get('/api/state')).body;
  assert.deepEqual(state.gifts, []);
});

test('mode masqué : désactivé par défaut, activé et gardé quand on modifie autre chose', async () => {
  const r = rig();
  assert.equal((await r.post('/api/people', { name: 'Camille' })).body.hidden, false);
  assert.equal((await r.patch('/api/people/1', { hidden: true })).body.hidden, true);
  assert.equal((await r.patch('/api/people/1', { tastes: 'thé' })).body.hidden, true);
  assert.equal((await r.get('/api/state')).body.people[0].hidden, true);
  assert.equal((await r.patch('/api/people/1', { hidden: 'oui' })).body.hidden, false);
  assert.equal((await r.post('/api/people', { name: 'Tom', hidden: true })).body.hidden, true);
});

test('anniversaire seulement : suivi par défaut, bascule dans les deux sens sans rien perdre', async () => {
  const r = rig();
  assert.equal((await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1 })).body.giftTracking, true);
  await r.post('/api/gifts', { title: 'Sac', personIds: [1], status: 'bought', occasion: 'birthday', year: 2027, price: 80 });
  assert.equal((await r.patch('/api/people/1', { giftTracking: false })).body.giftTracking, false);
  // Modifier autre chose ne rallume pas le suivi, et ses cadeaux sont toujours là.
  assert.equal((await r.patch('/api/people/1', { relation: 'amie' })).body.giftTracking, false);
  assert.equal((await r.get('/api/state')).body.gifts.length, 1);
  // Pas de nouveau cadeau tant que le suivi est éteint, ni d'idées par IA.
  const refused = await r.post('/api/gifts', { title: 'Livre', personIds: [1], status: 'idea' });
  assert.equal(refused.status, 400);
  assert.match(refused.body.message, /anniversaire seulement/);
  assert.equal((await r.post('/api/ideas', { personId: 1 })).status, 400);
  // Celui qu'elle avait déjà reste modifiable.
  assert.equal((await r.patch('/api/gifts/1', { price: 90 })).status, 200);
  assert.equal((await r.patch('/api/people/1', { giftTracking: true })).body.giftTracking, true);
  assert.equal((await r.post('/api/gifts', { title: 'Livre', personIds: [1], status: 'idea' })).status, 200);
  assert.equal((await r.post('/api/people', { name: 'Hugo', birthDay: 3, birthMonth: 5, giftTracking: false })).body.giftTracking, false);
});

test('une base d’avant reçoit la colonne, et tout le monde y garde son suivi des cadeaux', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { openDb } = await import('./db.ts');
  const { allPeople } = await import('./people.ts');
  const path = join(mkdtempSync(join(tmpdir(), 'giftrr-')), 'giftrr.db');
  const old = new DatabaseSync(path);
  old.exec("CREATE TABLE people (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, birth_day INTEGER, birth_month INTEGER, birth_year INTEGER, relation TEXT, tastes TEXT, created_at INTEGER NOT NULL); INSERT INTO people (name, created_at) VALUES ('Camille', 0);");
  old.close();
  const db = openDb(path);
  assert.deepEqual(allPeople(db).map((p) => [p.name, p.hidden, p.giftTracking]), [['Camille', false, true]]);
  db.close();
});
