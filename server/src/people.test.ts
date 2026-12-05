import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig } from './apptest.ts';

test('créer une personne : prénom obligatoire, unique sans tenir compte de la casse', async () => {
  const r = rig();
  assert.equal((await r.post('/api/people', { name: '  ' })).status, 400);
  const a = await r.post('/api/people', { name: ' Camille ', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé, randonnée' });
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { id: 1, name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé, randonnée', hidden: false });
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
