import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig } from './apptest.ts';

test('santé, état vide, route inconnue', async () => {
  const r = rig();
  assert.deepEqual((await r.get('/api/health')).body, { ok: true });
  assert.deepEqual((await r.get('/api/state')).body, { people: [], gifts: [], today: '2026-12-04', ai: false });
  assert.equal((await r.get('/api/nimporte')).status, 404);
});

test('une écriture venue d’un autre site est refusée, une lecture non', async () => {
  const r = rig();
  const res = await r.post('/api/people', { name: 'Camille' }, { origin: 'https://ailleurs.example', host: 'cadeaux.example.com' });
  assert.equal(res.status, 403);
  const ok = await r.post('/api/people', { name: 'Camille' }, { origin: 'https://cadeaux.example.com', host: 'cadeaux.example.com' });
  assert.equal(ok.status, 200);
  // Derrière un relais (Vite en dev, Traefik) l'hôte peut différer : le navigateur fait foi.
  const relais = await r.post('/api/people', { name: 'Marc' }, { origin: 'http://localhost:5187', host: 'localhost:3007', 'sec-fetch-site': 'same-origin' });
  assert.equal(relais.status, 200);
  const voisin = await r.post('/api/people', { name: 'Léa' }, { origin: 'https://autre.example.com', host: 'cadeaux.example.com', 'sec-fetch-site': 'same-site' });
  assert.equal(voisin.status, 403);
});

test('export : toute la base, en pièce jointe datée', async () => {
  const r = rig();
  await r.post('/api/people', { name: 'Camille' });
  const res = await r.get('/api/export');
  assert.equal(res.headers.get('content-disposition'), 'attachment; filename="giftrr-2026-12-04.json"');
  assert.equal(res.body.people.length, 1);
  assert.deepEqual(res.body.gifts, []);
});
