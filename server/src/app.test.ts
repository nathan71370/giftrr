import assert from 'node:assert/strict';
import { test } from 'node:test';
import { as, rig, testSignIn } from './apptest.ts';

test('santé, état vide, route inconnue', async () => {
  const r = rig();
  assert.deepEqual((await r.get('/api/health')).body, { ok: true });
  assert.deepEqual((await r.get('/api/state')).body, { people: [], gifts: [], budgets: [], customs: [], received: [], today: '2026-12-04', ai: false, currency: 'EUR', me: null, homeHref: null, accounts: [] });
  assert.equal((await r.get('/api/nimporte')).status, 404);
});

test('the home address set for the instance reaches the client, with or without sign-in', async () => {
  const open = rig({ homeHref: 'https://start.example.com' });
  const state = (await open.get('/api/state')).body;
  assert.deepEqual([state.me, state.homeHref], [null, 'https://start.example.com']);
  const signedIn = rig({ homeHref: 'https://start.example.com', signIn: testSignIn });
  assert.equal((await as(signedIn, 'u1').get('/api/state')).body.homeHref, 'https://start.example.com');
  assert.equal((await as(rig({ signIn: testSignIn }), 'u1').get('/api/state')).body.homeHref, null);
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

test('messages : en anglais par défaut, en français si le client le demande', async () => {
  const r = rig();
  const en = await r.post('/api/people', {}, { 'accept-language': 'en-GB,en;q=0.9' });
  assert.equal(en.status, 400);
  assert.equal(en.body.message, 'Give this person a name.');
  const none = await r.app.request('/api/gifts/9', { method: 'DELETE' });
  assert.equal(((await none.json()) as { message: string }).message, 'This gift no longer exists.');
  const fr = await r.post('/api/people', {}, { 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8' });
  assert.equal(fr.body.message, 'Donne un prénom à cette personne.');
});

test('devise : EUR par défaut, celle du serveur sinon, puis celle choisie dans l’appli', async () => {
  const r = rig();
  assert.equal((await r.get('/api/state')).body.currency, 'EUR');
  const usd = rig({ currency: 'USD' });
  assert.equal((await usd.get('/api/state')).body.currency, 'USD');
  const set = await usd.patch('/api/settings', { currency: 'GBP' });
  assert.deepEqual([set.status, set.body], [200, { currency: 'GBP' }]);
  assert.equal((await usd.get('/api/state')).body.currency, 'GBP');
  assert.equal((await usd.get('/api/export')).body.currency, 'GBP');
  for (const bad of ['gbp', 'XXXX', 'ZZZ', 12, null]) {
    const res = await usd.patch('/api/settings', { currency: bad });
    assert.equal(res.status, 400, String(bad));
    assert.match(res.body.message, /devise/);
  }
  assert.equal((await usd.get('/api/state')).body.currency, 'GBP');
});
