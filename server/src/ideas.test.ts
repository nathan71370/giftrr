import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig, T0 } from './apptest.ts';
import { buildPrompt, cleanIdeas, createAnthropicIdeaMaker, createLlmIdeaMaker, providerOf } from './ideas.ts';
import type { Gift, Person } from './types.ts';

test('cleanIdeas : ne lève jamais, quelle que soit la réponse', () => {
  assert.deepEqual(cleanIdeas('n’importe quoi', []), []);
  assert.deepEqual(cleanIdeas(null, []), []);
  assert.deepEqual(cleanIdeas({ ideas: 'non' }, []), []);
  assert.deepEqual(cleanIdeas({ ideas: [null, 3, {}, { title: '   ' }] }, []), []);
});

test('cleanIdeas : doublons et cadeaux déjà connus retirés, six au plus, prix nettoyé', () => {
  const raw = { ideas: [
    { title: 'Écharpe en laine', why: 'x', price: 40 },
    { title: 'Carnet de voyage', why: 'Elle aime écrire', price: '25 €' },
    { title: 'carnet de  VOYAGE', why: 'doublon' },
    ...Array.from({ length: 8 }, (_, i) => ({ title: `Idée ${i}`, why: '', price: 10.4 })),
  ] };
  const out = cleanIdeas(raw, ['echarpe en LAINE']);
  assert.equal(out.length, 6);
  assert.deepEqual(out[0], { title: 'Carnet de voyage', why: 'Elle aime écrire', price: null });
  assert.deepEqual(out[1], { title: 'Idée 0', why: '', price: 10 });
  assert.equal(cleanIdeas([{ title: 'Tableau nu accepté' }], []).length, 1);
});

const camille: Person = { id: 1, name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé, randonnée', hidden: false, giftTracking: true };
const papa: Person = { id: 2, name: 'Papa', birthDay: null, birthMonth: null, birthYear: null, relation: null, tastes: null, hidden: false, giftTracking: true };
const g = (o: Partial<Gift>): Gift => ({ id: 1, personIds: [1], title: 'x', status: 'bought', occasion: 'christmas', year: 2025, date: null, price: null, place: null, link: null, note: null, rating: null, customId: null, createdAt: 0, ...o });

test('buildPrompt : la personne, ses goûts, son historique noté, rien des autres', () => {
  const gifts = [g({ title: 'Sac à dos', rating: 9 }), g({ id: 2, title: 'Perceuse', personIds: [2] }), g({ id: 3, title: 'Théière', status: 'idea', occasion: null, year: null }), g({ id: 4, title: 'Week-end', personIds: [1, 2], rating: 6 })];
  const { system, user } = buildPrompt({ personId: 1, occasion: 'birthday', budget: 50, hint: 'quelque chose pour la maison' }, { people: [camille, papa], gifts, today: '2026-12-04' }, 'fr');
  assert.match(user, /Camille, 30 ans/);
  assert.match(user, /compagne/);
  assert.match(user, /thé, randonnée/);
  assert.match(user, /Sac à dos, 2025, noté 9\/10/);
  assert.match(user, /Week-end, 2025, commun avec Papa, noté 6\/10/);
  assert.match(user, /à ne pas reproposer :\n- Théière/);
  assert.doesNotMatch(user, /Perceuse/);
  assert.match(user, /son anniversaire/);
  assert.match(user, /50 EUR/);
  assert.match(user, /pour la maison/);
  assert.match(system, /JSON/);
  assert.match(system, /en français/);
});

test('buildPrompt : en anglais, tout le texte et la consigne de langue changent', () => {
  const gifts = [g({ title: 'Backpack', rating: 9 }), g({ id: 4, title: 'Weekend away', personIds: [1, 2], rating: 6 }), g({ id: 3, title: 'Teapot', status: 'idea', occasion: null, year: null })];
  const { system, user } = buildPrompt({ personId: 1, occasion: 'birthday', budget: 50 }, { people: [camille, papa], gifts, today: '2026-12-04' }, 'en');
  assert.match(user, /Camille, turning 30 this year/);
  assert.match(user, /Backpack, 2025, scored 9\/10/);
  assert.match(user, /Weekend away, 2025, shared with Papa, scored 6\/10/);
  assert.match(user, /do not suggest again:\n- Teapot/);
  assert.match(user, /their birthday/);
  assert.match(user, /50 EUR/);
  const usd = buildPrompt({ personId: 1, budget: 50 }, { people: [camille, papa], gifts, today: '2026-12-04', currency: 'USD' }, 'en');
  assert.match(usd.user, /50 USD/);
  assert.match(usd.system, /price in USD/);
  assert.match(system, /Write in English/);
  assert.doesNotMatch(system + user, /Personne|Budget :|français/);
});

test('route : personne inconnue, IA absente, IA en panne, réponse nettoyée', async () => {
  const sans = rig();
  await sans.post('/api/people', { name: 'Camille' });
  assert.equal((await sans.post('/api/ideas', { personId: 9 })).status, 404);
  const off = await sans.post('/api/ideas', { personId: 1 });
  assert.equal(off.status, 503);
  assert.match(off.body.message, /clé/);

  const panne = rig({ ideas: { suggest: async () => { throw new Error('boum'); } } });
  await panne.post('/api/people', { name: 'Camille' });
  const ko = await panne.post('/api/ideas', { personId: 1 });
  assert.equal(ko.status, 502);
  assert.match(ko.body.message, /réessaie plus tard/);

  let seen = '';
  const ok = rig({ ideas: { suggest: async (p) => { seen = p.user; return { ideas: [{ title: 'Théière', why: 'déjà en idée' }, { title: 'Gourde isotherme', why: 'Pour ses randonnées', price: 30 }] }; } } });
  await ok.post('/api/people', { name: 'Camille' });
  await ok.post('/api/gifts', { title: 'théière', personIds: [1] });
  assert.equal((await ok.get('/api/state')).body.ai, true);
  const res = await ok.post('/api/ideas', { personId: 1, occasion: 'christmas', budget: 40 });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.ideas, [{ title: 'Gourde isotherme', why: 'Pour ses randonnées', price: 30 }]);
  assert.match(seen, /Noël/);

  const vide = rig({ ideas: { suggest: async () => 'du texte' } });
  await vide.post('/api/people', { name: 'Camille' });
  assert.deepEqual((await vide.post('/api/ideas', { personId: 1 })).body, { ideas: [] });
});

test('createLlmIdeaMaker : bonne adresse, clé en en-tête, JSON décodé, texte autour → null', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const answer = (content: string, status = 200) => (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init! });
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });
  }) as typeof fetch;
  const maker = createLlmIdeaMaker({ baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'cle-de-test', model: 'm', fetch: answer('{"ideas":[]}') });
  assert.deepEqual(await maker.suggest({ system: 's', user: 'u' }), { ideas: [] });
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, 'Bearer cle-de-test');
  const bavard = createLlmIdeaMaker({ baseUrl: 'https://x', apiKey: 'k', model: 'm', fetch: answer('Voici : {"ideas":[]} bonne journée') });
  assert.equal(await bavard.suggest({ system: 's', user: 'u' }), null);
  const ko = createLlmIdeaMaker({ baseUrl: 'https://x', apiKey: 'k', model: 'm', fetch: answer('', 429) });
  await assert.rejects(() => ko.suggest({ system: 's', user: 'u' }), /429/);
});

test('providerOf : demandé, sinon deviné à la clé', () => {
  assert.equal(providerOf('gsk_abc'), 'openai');
  assert.equal(providerOf('sk-ant-abc'), 'anthropic');
  assert.equal(providerOf('gsk_abc', 'Anthropic'), 'anthropic');
  assert.equal(providerOf('sk-ant-abc', 'openai'), 'openai');
});

test('createAnthropicIdeaMaker : API Messages, clé transmise, format JSON imposé, refus et panne levés', async () => {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const answer = (message: Record<string, unknown>, status = 200) => (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(status === 200 ? { id: 'msg_1', type: 'message', role: 'assistant', model: 'm', usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', ...message } : { type: 'error', error: { type: 'invalid_request_error', message: 'non' } }), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const text = (t: string) => ({ content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: t }] });
  const maker = createAnthropicIdeaMaker({ apiKey: 'cle-de-test', model: 'claude-test', fetch: answer(text('{"ideas":[{"title":"Gourde","why":"x","price":30}]}')) });
  assert.deepEqual(await maker.suggest({ system: 's', user: 'u' }), { ideas: [{ title: 'Gourde', why: 'x', price: 30 }] });
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.match(`${calls[0].headers.get('x-api-key')} ${calls[0].headers.get('authorization')}`, /cle-de-test/);
  assert.equal(calls[0].body.model, 'claude-test');
  assert.equal(calls[0].body.system, 's');
  assert.deepEqual(calls[0].body.messages, [{ role: 'user', content: 'u' }]);
  assert.equal((calls[0].body.output_config as { format: { type: string } }).format.type, 'json_schema');
  const refus = createAnthropicIdeaMaker({ apiKey: 'k', model: 'm', fetch: answer({ content: [], stop_reason: 'refusal' }) });
  await assert.rejects(() => refus.suggest({ system: 's', user: 'u' }), /declined/);
  const ko = createAnthropicIdeaMaker({ apiKey: 'k', model: 'm', fetch: answer({}, 400) });
  await assert.rejects(() => ko.suggest({ system: 's', user: 'u' }), /400/);
});

test('the ideas suggested are kept per person: read again, replaced by the next ones, cleared, gone with the person', async () => {
  let answer: unknown = { ideas: [{ title: 'Gourde isotherme', why: 'Pour ses randonnées', price: 30 }, { title: 'Plaid', why: '', price: 45 }] };
  const r = rig({ ideas: { suggest: async () => answer } });
  await r.post('/api/people', { name: 'Camille' });
  await r.post('/api/people', { name: 'Marc' });
  const nothing = { ideas: [], occasion: null, budget: null, hint: null, at: null };
  assert.deepEqual((await r.get('/api/ideas/1')).body, nothing);
  assert.equal((await r.get('/api/ideas/9')).status, 404);
  assert.equal((await r.get('/api/ideas/abc')).status, 404);

  await r.post('/api/ideas', { personId: 1, occasion: 'christmas', budget: 50, hint: ' pour la maison ' });
  const saved = { ideas: [{ title: 'Gourde isotherme', why: 'Pour ses randonnées', price: 30 }, { title: 'Plaid', why: '', price: 45 }], occasion: 'christmas', budget: 50, hint: 'pour la maison', at: T0 };
  assert.deepEqual((await r.get('/api/ideas/1')).body, saved);
  assert.deepEqual((await r.get('/api/ideas/2')).body, nothing);

  // An answer with nothing usable, or a failure, leaves them in place.
  answer = 'du texte';
  assert.deepEqual((await r.post('/api/ideas', { personId: 1 })).body, { ideas: [] });
  assert.deepEqual((await r.get('/api/ideas/1')).body, saved);

  // The next ideas replace them, with what was asked that time.
  r.advance(1000);
  answer = { ideas: [{ title: 'Jumelles', why: 'x', price: 80 }] };
  await r.post('/api/ideas', { personId: 1 });
  assert.deepEqual((await r.get('/api/ideas/1')).body, { ideas: [{ title: 'Jumelles', why: 'x', price: 80 }], occasion: null, budget: null, hint: null, at: T0 + 1000 });

  assert.equal((await r.del('/api/ideas/9')).status, 404);
  assert.equal((await r.del('/api/ideas/1')).status, 200);
  assert.deepEqual((await r.get('/api/ideas/1')).body, nothing);

  await r.post('/api/ideas', { personId: 2 });
  await r.del('/api/people/2');
  assert.equal((r.db.prepare('SELECT COUNT(*) AS n FROM suggestions').get() as { n: number }).n, 0);
});
