import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig } from './apptest.ts';
import { budgetFor, budgetLeft } from './occasions.ts';

test('budgets: set several at once, change one, remove one', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1 }); // 1
  await r.post('/api/people', { name: 'Marc' }); // 2
  let res = await r.post('/api/budgets', { budgets: [{ personId: 1, occasion: 'christmas', amount: 80 }, { personId: 2, occasion: 'christmas', amount: 49.999 }, { personId: 1, occasion: 'birthday', amount: 120 }] });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.budgets, [
    { personId: 1, occasion: 'birthday', amount: 120 },
    { personId: 1, occasion: 'christmas', amount: 80 },
    { personId: 2, occasion: 'christmas', amount: 50 },
  ]);
  res = await r.post('/api/budgets', { budgets: [{ personId: 1, occasion: 'christmas', amount: 100 }, { personId: 2, occasion: 'christmas', amount: null }, { personId: 1, occasion: 'birthday', amount: 0 }] });
  assert.deepEqual(res.body.budgets, [{ personId: 1, occasion: 'christmas', amount: 100 }]);
  const state = (await r.get('/api/state')).body;
  assert.deepEqual(state.budgets, [{ personId: 1, occasion: 'christmas', amount: 100 }]);
  assert.deepEqual((await r.get('/api/export')).body.budgets, state.budgets);
});

test('budgets: refused input changes nothing; a removed person takes their budgets along', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille' });
  for (const [bad, status, pattern] of [
    [{}, 400, /liste/],
    [{ budgets: [] }, 400, /liste/],
    [{ budgets: [{ personId: 1, occasion: 'treat', amount: 10 }] }, 400, /liste/],
    [{ budgets: [{ personId: 1, occasion: 'christmas', amount: -5 }] }, 400, /montant/],
    [{ budgets: [{ personId: 1, occasion: 'christmas', amount: '50' }] }, 400, /montant/],
    [{ budgets: [{ personId: 1, occasion: 'christmas', amount: 50 }, { personId: 9, occasion: 'christmas', amount: 50 }] }, 404, /n’existe plus/],
  ] as const) {
    const res = await r.post('/api/budgets', bad);
    assert.equal(res.status, status, JSON.stringify(bad));
    assert.match(res.body.message, pattern);
  }
  assert.deepEqual((await r.get('/api/state')).body.budgets, []);
  await r.post('/api/budgets', { budgets: [{ personId: 1, occasion: 'christmas', amount: 50 }] });
  await r.del('/api/people/1');
  assert.deepEqual((await r.get('/api/state')).body.budgets, []);
});

test('budgetFor and budgetLeft: what is left, or by how much it is overspent', () => {
  const budgets = [{ personId: 1, occasion: 'christmas' as const, amount: 80 }];
  assert.equal(budgetFor(budgets, 1, 'christmas'), 80);
  assert.equal(budgetFor(budgets, 1, 'birthday'), null);
  assert.equal(budgetFor(budgets, 2, 'christmas'), null);
  assert.equal(budgetFor(budgets, 1, 'treat'), null);
  assert.deepEqual(budgetLeft(80, 45.5), { left: 34.5, over: 0 });
  assert.deepEqual(budgetLeft(80, 80), { left: 0, over: 0 });
  assert.deepEqual(budgetLeft(80, 95.1), { left: 0, over: 15.1 });
});
