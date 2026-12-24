import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig } from './apptest.ts';

// The test clock starts on 2026-12-04.
async function family() {
  const r = rig();
  const camille = (await r.post('/api/people', { name: 'Camille', birthDay: 9, birthMonth: 1 })).body.id as number;
  const marc = (await r.post('/api/people', { name: 'Marc' })).body.id as number;
  return { r, camille, marc };
}

test('a received gift: who gave it, the occasion and the year; this year and no occasion by default', async () => {
  const { r, camille, marc } = await family();
  const a = await r.post('/api/received', { title: ' Montre ', personIds: [camille], occasion: 'birthday', year: 2025, note: 'Portée tous les jours' });
  assert.equal(a.status, 200);
  assert.deepEqual({ ...a.body, id: 0, createdAt: 0 }, { id: 0, createdAt: 0, title: 'Montre', personIds: [camille], occasion: 'birthday', year: 2025, note: 'Portée tous les jours' });
  const b = await r.post('/api/received', { title: 'Livre', personIds: [marc, camille] });
  assert.equal(b.body.occasion, 'treat');
  assert.equal(b.body.year, 2026);
  assert.deepEqual(b.body.personIds, [camille, marc]);
  // The most recent year first.
  assert.deepEqual((await r.get('/api/state')).body.received.map((x: { title: string }) => x.title), ['Livre', 'Montre']);
  assert.equal((await r.get('/api/export')).body.received.length, 2);
});

test('a received gift: what is refused', async () => {
  const { r, camille } = await family();
  assert.equal((await r.post('/api/received', { personIds: [camille] })).body.message, 'Donne un nom à ce cadeau reçu.');
  assert.equal((await r.post('/api/received', { title: 'Livre', personIds: [] })).body.message, 'Choisis qui te l’a offert.');
  assert.equal((await r.post('/api/received', { title: 'Livre', personIds: [999] })).status, 400);
  assert.equal((await r.post('/api/received', { title: 'Livre', personIds: [camille], occasion: 'easter' })).status, 400);
  assert.equal((await r.post('/api/received', { title: 'Livre', personIds: [camille], year: 1800 })).status, 400);
  assert.equal((await r.patch('/api/received/999', { title: 'x' })).status, 404);
  assert.equal((await r.del('/api/received/999')).status, 404);
});

test('a received gift: changing keeps what is not sent; deleting', async () => {
  const { r, camille, marc } = await family();
  const id = (await r.post('/api/received', { title: 'Montre', personIds: [camille], occasion: 'christmas', year: 2024 })).body.id;
  const p = await r.patch(`/api/received/${id}`, { personIds: [marc], note: 'Rendue' });
  assert.deepEqual([p.body.title, p.body.occasion, p.body.year, p.body.personIds, p.body.note], ['Montre', 'christmas', 2024, [marc], 'Rendue']);
  assert.equal((await r.del(`/api/received/${id}`)).status, 200);
  assert.deepEqual((await r.get('/api/state')).body.received, []);
});

test('removing a person: what they gave alone goes, what they gave with someone else stays', async () => {
  const { r, camille, marc } = await family();
  await r.post('/api/received', { title: 'Montre', personIds: [camille] });
  await r.post('/api/received', { title: 'Voyage', personIds: [camille, marc] });
  await r.del(`/api/people/${camille}`);
  const left = (await r.get('/api/state')).body.received;
  assert.deepEqual(left.map((x: { title: string; personIds: number[] }) => [x.title, x.personIds]), [['Voyage', [marc]]]);
});
