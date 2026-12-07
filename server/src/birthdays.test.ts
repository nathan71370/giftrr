import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, rig } from './apptest.ts';
import { parseBirthday } from './occasions.ts';

// L'horloge des tests : le 4 décembre 2026.

test('parseBirthday : avec ou sans année, et seulement des dates qui existent', () => {
  assert.deepEqual(parseBirthday('1990-03-08'), { day: 8, month: 3, year: 1990 });
  assert.deepEqual(parseBirthday('--03-08'), { day: 8, month: 3, year: null });
  assert.deepEqual(parseBirthday(' 03-08 '), { day: 8, month: 3, year: null });
  assert.deepEqual(parseBirthday('--02-29'), { day: 29, month: 2, year: null });
  assert.deepEqual(parseBirthday('2000-02-29'), { day: 29, month: 2, year: 2000 });
  for (const bad of ['2001-02-29', '--13-01', '03-32', '8 mars', '1990-3-8', '', null, 19900308]) assert.equal(parseBirthday(bad), null, String(bad));
});

test('GET /api/birthdays : tout le monde, du plus proche au plus lointain, avec l’âge et l’état du cadeau', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996 });
  await r.post('/api/people', { name: 'Hugo', birthDay: 4, birthMonth: 12, giftTracking: false });
  await r.post('/api/people', { name: 'Léa', birthDay: 3, birthMonth: 12, birthYear: 2001 });
  await r.post('/api/people', { name: 'Marc', birthDay: 20, birthMonth: 12, birthYear: 1960 });
  await r.post('/api/people', { name: 'Sans date' });
  await r.post('/api/gifts', { title: 'Sac', personIds: [1], status: 'bought', occasion: 'birthday', year: 2027 });
  await r.post('/api/gifts', { title: 'Vinyle', personIds: [4], status: 'idea', occasion: 'birthday', year: 2026 });
  // Une idée sans occasion, ou un cadeau d'une autre année, ne compte pas pour cet anniversaire.
  await r.post('/api/gifts', { title: 'Livre', personIds: [3], status: 'idea' });
  await r.post('/api/gifts', { title: 'Écharpe', personIds: [3], status: 'bought', occasion: 'birthday', year: 2026 });

  const all = await r.get('/api/birthdays');
  assert.equal(all.status, 200);
  assert.equal(all.body.today, '2026-12-04');
  assert.deepEqual(all.body.birthdays, [
    { id: 2, name: 'Hugo', birthday: '--12-04', next: '2026-12-04', days: 0, age: null, giftTracking: false, gift: null },
    { id: 4, name: 'Marc', birthday: '1960-12-20', next: '2026-12-20', days: 16, age: 66, giftTracking: true, gift: 'idea' },
    { id: 1, name: 'Camille', birthday: '1996-01-12', next: '2027-01-12', days: 39, age: 31, giftTracking: true, gift: 'bought' },
    { id: 3, name: 'Léa', birthday: '2001-12-03', next: '2027-12-03', days: 364, age: 26, giftTracking: true, gift: 'none' },
  ]);
  assert.deepEqual((await r.get('/api/birthdays?days=16')).body.birthdays.map((b: any) => b.name), ['Hugo', 'Marc']);
  assert.deepEqual((await r.get('/api/birthdays?days=0')).body.birthdays.map((b: any) => b.name), ['Hugo']);
  for (const bad of ['-1', '367', '1.5', 'x', '']) assert.equal((await r.get(`/api/birthdays?days=${bad}`)).status, 400, bad);
  r.advance(DAY);
  assert.equal((await r.get('/api/birthdays')).body.birthdays.at(-1).name, 'Hugo');
});

test('import : crée des personnes sans cadeaux, ne crée pas de doublon, complète ce qui manque', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Léa' });
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1 });
  await r.post('/api/people', { name: 'Marc', birthDay: 2, birthMonth: 10, birthYear: 1960 });
  const res = await r.post('/api/birthdays/import', [
    { name: 'Hugo', birthday: '1990-12-23' },
    { name: ' Inès ', birthday: '--03-08' },
    { name: 'INES', birthday: '03-08' },
    { name: 'lea', birthday: '2001-12-27' },
    { name: 'Camille', birthday: '1996-01-12' },
    { name: 'Camille', birthday: '--01-12' },
    { name: 'marc', birthday: '1961-10-02' },
    { name: 'Marc', birthday: '--10-02' },
    { name: 'Zoé', birthday: '2001-02-29' },
    { name: 'Tom', birthday: '2090-01-01' },
    { name: '', birthday: '--01-01' },
    'n’importe quoi',
  ]);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    created: [{ id: 4, name: 'Hugo', birthday: '1990-12-23' }, { id: 5, name: 'Inès', birthday: '--03-08' }],
    completed: [{ id: 1, name: 'Léa', birthday: '2001-12-27' }, { id: 2, name: 'Camille', birthday: '1996-01-12' }],
    skipped: [
      { id: 5, name: 'Inès', birthday: '--03-08', reason: 'already_set' },
      { id: 2, name: 'Camille', birthday: '1996-01-12', reason: 'already_set' },
      { id: 3, name: 'Marc', birthday: '1960-10-02', reason: 'different' },
      { id: 3, name: 'Marc', birthday: '1960-10-02', reason: 'already_set' },
      { name: 'Zoé', birthday: '2001-02-29', reason: 'invalid_birthday' },
      { name: 'Tom', birthday: '2090-01-01', reason: 'invalid_birthday' },
      { name: null, birthday: '--01-01', reason: 'invalid_name' },
      { name: null, birthday: null, reason: 'invalid_name' },
    ],
  });
  const people = (await r.get('/api/state')).body.people;
  assert.deepEqual(people.map((p: any) => [p.name, p.giftTracking]), [['Camille', true], ['Hugo', false], ['Inès', false], ['Léa', true], ['Marc', true]]);
  // Relancer le même import ne change plus rien.
  const again = await r.post('/api/birthdays/import', [{ name: 'Hugo', birthday: '1990-12-23' }, { name: 'Inès', birthday: '--03-08' }]);
  assert.deepEqual([again.body.created, again.body.completed, again.body.skipped.length], [[], [], 2]);
  assert.equal((await r.get('/api/state')).body.people.length, 5);
});

test('import : il faut une liste, de 1 à 1000 lignes, et pas depuis un autre site', async () => {
  const r = rig();
  for (const bad of [{}, [], { name: 'Hugo', birthday: '--01-01' }, Array.from({ length: 1001 }, (_, i) => ({ name: `P${i}`, birthday: '--01-01' }))]) {
    const res = await r.post('/api/birthdays/import', bad);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /liste/);
  }
  const elsewhere = await r.post('/api/birthdays/import', [{ name: 'Hugo', birthday: '--01-01' }], { origin: 'https://ailleurs.example', host: 'cadeaux.example.com' });
  assert.equal(elsewhere.status, 403);
  assert.equal((await r.get('/api/state')).body.people.length, 0);
});
