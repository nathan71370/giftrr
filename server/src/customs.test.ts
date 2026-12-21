import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, rig } from './apptest.ts';
import { customDateIn, nextCustom, upcoming } from './occasions.ts';

// The test clock starts on 2026-12-04.
const fixed = (day: number, month: number) => ({ month, day, week: null, weekday: null });
const nth = (week: number, weekday: number, month: number) => ({ month, day: null, week, weekday });

test('customDateIn: a fixed day, a 29 February, the n-th and the last weekday of a month', () => {
  assert.equal(customDateIn(fixed(14, 2), 2027), '2027-02-14');
  assert.equal(customDateIn(fixed(29, 2), 2027), '2027-02-28');
  assert.equal(customDateIn(fixed(29, 2), 2028), '2028-02-29');
  // Last Sunday of May (French Mother's Day), second Sunday of May, third Sunday of June, fourth Thursday of November.
  assert.equal(customDateIn(nth(5, 0, 5), 2027), '2027-05-30');
  assert.equal(customDateIn(nth(5, 0, 5), 2026), '2026-05-31');
  assert.equal(customDateIn(nth(2, 0, 5), 2027), '2027-05-09');
  assert.equal(customDateIn(nth(3, 0, 6), 2027), '2027-06-20');
  assert.equal(customDateIn(nth(4, 4, 11), 2026), '2026-11-26');
  assert.equal(customDateIn(nth(1, 1, 2), 2027), '2027-02-01');
  assert.equal(customDateIn(nth(5, 6, 2), 2028), '2028-02-26');
});

test('nextCustom: today counts, yesterday waits for next year', () => {
  assert.equal(nextCustom(fixed(4, 12), '2026-12-04'), '2026-12-04');
  assert.equal(nextCustom(fixed(3, 12), '2026-12-04'), '2027-12-03');
  assert.equal(nextCustom(nth(5, 0, 5), '2026-12-04'), '2027-05-30');
});

async function family() {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1 });
  await r.post('/api/people', { name: 'Marc' });
  await r.post('/api/people', { name: 'Tonton', giftTracking: false });
  return r;
}

test('an occasion is created, read in the state and the export, changed and deleted', async () => {
  const r = await family();
  const made = await r.post('/api/occasions', { name: '  Saint-Valentin ', month: 2, day: 14, personIds: [1] });
  assert.equal(made.status, 200);
  assert.deepEqual(made.body, { id: 1, name: 'Saint-Valentin', month: 2, day: 14, week: null, weekday: null, personIds: [1] });
  assert.deepEqual((await r.get('/api/state')).body.customs, [made.body]);
  assert.deepEqual((await r.get('/api/export')).body.customs, [made.body]);

  const changed = await r.patch('/api/occasions/1', { name: 'Fête des mères', day: null, week: 5, weekday: 0, month: 5, personIds: [1, 2] });
  assert.deepEqual(changed.body, { id: 1, name: 'Fête des mères', month: 5, day: null, week: 5, weekday: 0, personIds: [1, 2] });
  assert.equal((await r.patch('/api/occasions/1', { name: 'Fête' })).body.week, 5);

  assert.equal((await r.del('/api/occasions/1')).status, 200);
  assert.deepEqual((await r.get('/api/state')).body.customs, []);
  assert.equal((await r.del('/api/occasions/1')).status, 404);
  assert.equal((await r.patch('/api/occasions/1', { name: 'x' })).status, 404);
});

test('what is refused: no name, no people, a date that does not exist, both rules, someone "birthday only"', async () => {
  const r = await family();
  const bad = async (b: unknown) => { const res = await r.post('/api/occasions', b); assert.equal(res.status, 400, JSON.stringify(b)); return res.body.message; };
  assert.match(await bad({ month: 2, day: 14, personIds: [1] }), /nom/);
  assert.match(await bad({ name: 'x', month: 2, day: 14, personIds: [] }), /personne/);
  assert.match(await bad({ name: 'x', month: 2, day: 14, personIds: [9] }), /n’existe plus/);
  await bad({ name: 'x', month: 2, day: 30, personIds: [1] });
  await bad({ name: 'x', month: 13, day: 1, personIds: [1] });
  await bad({ name: 'x', month: 5, personIds: [1] });
  await bad({ name: 'x', month: 5, week: 6, weekday: 0, personIds: [1] });
  await bad({ name: 'x', month: 5, week: 1, weekday: 7, personIds: [1] });
  await bad({ name: 'x', month: 5, day: 3, week: 1, weekday: 0, personIds: [1] });
  assert.match(await bad({ name: 'x', month: 2, day: 14, personIds: [3] }), /anniversaire seulement/);
});

test('a gift for an occasion gets its date from it, and shows on its card in Upcoming', async () => {
  const r = await family();
  await r.post('/api/occasions', { name: 'Saint-Valentin', month: 2, day: 14, personIds: [1] });
  const g = await r.post('/api/gifts', { title: 'Roses', personIds: [1], status: 'bought', customId: 1, year: 2027 });
  assert.equal(g.status, 200);
  assert.deepEqual([g.body.occasion, g.body.customId, g.body.year, g.body.date], ['treat', 1, 2027, '2027-02-14']);
  // Needs a year, an occasion that exists, and people who are part of it.
  assert.equal((await r.post('/api/gifts', { title: 'x', personIds: [1], status: 'bought', customId: 1 })).status, 400);
  assert.equal((await r.post('/api/gifts', { title: 'x', personIds: [1], status: 'bought', customId: 7, year: 2027 })).status, 400);
  assert.match((await r.post('/api/gifts', { title: 'x', personIds: [2], status: 'bought', customId: 1, year: 2027 })).body.message, /Marc ne fait pas partie/);
  await r.post('/api/gifts', { title: 'Restaurant', personIds: [1], status: 'idea', customId: 1, year: 2027 });
  await r.post('/api/gifts', { title: 'Livre', personIds: [1], status: 'idea' });

  const cards = upcoming((await r.get('/api/state')).body);
  // Christmas 2026, Camille's birthday, then Valentine's Day: and no second "just because" card for the roses.
  assert.deepEqual(cards.map((c) => c.key), ['noel', 'b1', 'c1']);
  const card = cards[2];
  assert.deepEqual([card.kind, card.date, card.year, card.days, card.custom?.name], ['treat', '2027-02-14', 2027, 72, 'Saint-Valentin']);
  assert.deepEqual(card.rows.map((row) => [row.person.name, row.bought.map((x) => x.title), row.ideas]), [['Camille', ['Roses'], 2]]);
});

test('the occasion comes back the year after, with nothing bought yet', async () => {
  const r = await family();
  await r.post('/api/occasions', { name: 'Saint-Valentin', month: 2, day: 14, personIds: [1, 2] });
  await r.post('/api/gifts', { title: 'Roses', personIds: [1], status: 'bought', customId: 1, year: 2027 });
  r.advance(73 * DAY); // 2027-02-15
  const card = upcoming((await r.get('/api/state')).body).find((c) => c.key === 'c1')!;
  assert.equal(card.date, '2028-02-14');
  assert.deepEqual(card.rows.map((row) => [row.person.name, row.bought.length]), [['Camille', 0], ['Marc', 0]]);
  // Marc goes "birthday only": he stays part of the occasion but has nothing to prepare, and the occasion can still be saved.
  await r.patch('/api/people/2', { giftTracking: false });
  assert.equal((await r.patch('/api/occasions/1', { name: 'Valentin' })).status, 200);
  assert.deepEqual(upcoming((await r.get('/api/state')).body).find((c) => c.key === 'c1')!.rows.map((row) => row.person.name), ['Camille']);
  // The roses are given: they can be scored.
  assert.equal((await r.patch('/api/gifts/1', { rating: 9 })).body.rating, 9);
});

test('moving the occasion moves the gifts not given yet, never the ones already given', async () => {
  const r = await family();
  await r.post('/api/occasions', { name: 'Anniversaire de mariage', month: 12, day: 1, personIds: [1] });
  await r.post('/api/gifts', { title: 'Passé', personIds: [1], status: 'bought', customId: 1, year: 2026 });
  await r.post('/api/gifts', { title: 'Futur', personIds: [1], status: 'bought', customId: 1, year: 2027 });
  await r.patch('/api/occasions/1', { day: 20, month: 6 });
  const gifts = (await r.get('/api/state')).body.gifts;
  assert.deepEqual(gifts.map((g: any) => g.date), ['2026-12-01', '2027-06-20']);
  // Scoring the old gift leaves its date alone.
  assert.equal((await r.patch('/api/gifts/1', { rating: 8 })).body.date, '2026-12-01');
  // Choosing another occasion takes the gift off this one.
  const moved = await r.patch('/api/gifts/2', { occasion: 'christmas', year: 2027 });
  assert.deepEqual([moved.body.occasion, moved.body.customId, moved.body.date], ['christmas', null, null]);
});

test('deleting the occasion keeps its gifts as "just because" gifts; deleting its last person deletes it', async () => {
  const r = await family();
  await r.post('/api/occasions', { name: 'Saint-Valentin', month: 2, day: 14, personIds: [1] });
  await r.post('/api/occasions', { name: 'Fête des pères', month: 6, week: 3, weekday: 0, personIds: [2] });
  await r.post('/api/gifts', { title: 'Roses', personIds: [1], status: 'bought', customId: 1, year: 2027 });
  await r.del('/api/occasions/1');
  const g = (await r.get('/api/state')).body.gifts[0];
  assert.deepEqual([g.occasion, g.customId, g.date], ['treat', null, '2027-02-14']);
  await r.del('/api/people/2');
  assert.deepEqual((await r.get('/api/state')).body.customs, []);
});

test('the birthdays endpoint is untouched by occasions', async () => {
  const r = await family();
  await r.post('/api/occasions', { name: 'Saint-Valentin', month: 2, day: 14, personIds: [1] });
  const res = await r.get('/api/birthdays');
  assert.deepEqual(Object.keys(res.body), ['today', 'birthdays']);
  assert.deepEqual(res.body.birthdays, [{ id: 1, name: 'Camille', birthday: '--01-12', next: '2027-01-12', days: 39, age: null, giftTracking: true, gift: 'none' }]);
});
