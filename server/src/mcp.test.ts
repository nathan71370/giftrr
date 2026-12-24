import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rig, type Rig } from './apptest.ts';

const TOKEN = 'secret-de-test';

let nextId = 1;
function rpc(r: Rig, method: string, params: unknown = {}, token: string | null = TOKEN): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  if (token !== null) headers.authorization = `Bearer ${token}`;
  return Promise.resolve(r.app.request('/mcp', { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }) }));
}
async function call(r: Rig, name: string, args: Record<string, unknown> = {}): Promise<{ data: any; text: string; isError: boolean }> {
  const res = await rpc(r, 'tools/call', { name, arguments: args });
  assert.equal(res.status, 200);
  const result = ((await res.json()) as any).result as { content: { text: string }[]; isError?: boolean };
  const text = result.content[0].text;
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* un message d'erreur */ }
  return { data, text, isError: !!result.isError };
}

/** Une famille : Camille (masquée), Marc, et Hugo en « anniversaire seulement ». */
async function family(): Promise<Rig> {
  const r = rig({ mcpToken: TOKEN });
  await r.post('/api/people', { name: 'Camille', birthDay: 12, birthMonth: 1, birthYear: 1996, relation: 'compagne', tastes: 'thé', hidden: true });
  await r.post('/api/people', { name: 'Marc', birthDay: 20, birthMonth: 12, birthYear: 1960 });
  await r.post('/api/people', { name: 'Hugo', birthDay: 6, birthMonth: 12, giftTracking: false });
  await r.post('/api/gifts', { title: 'Liseuse', personIds: [1], status: 'bought', occasion: 'christmas', year: 2025, price: 139 });
  await r.post('/api/gifts', { title: 'Sac', personIds: [1], status: 'bought', occasion: 'birthday', year: 2027, price: 80 });
  await r.post('/api/gifts', { title: 'Vinyle', personIds: [2], status: 'bought', occasion: 'christmas', year: 2026, price: 31, place: 'Disquaire' });
  await r.post('/api/gifts', { title: 'Gants', personIds: [2], status: 'idea', note: 'taille L' });
  return r;
}

test('MCP : 503 sans MCP_TOKEN, 401 sans jeton ou avec un mauvais', async () => {
  const off = rig();
  assert.equal((await rpc(off, 'tools/list')).status, 503);
  assert.equal((await rpc(off, 'tools/list', {}, null)).status, 503);
  const r = rig({ mcpToken: TOKEN });
  for (const bad of [null, 'faux', `${TOKEN}x`, '']) {
    const res = await rpc(r, 'tools/list', {}, bad);
    assert.equal(res.status, 401, String(bad));
    assert.match(res.headers.get('www-authenticate') ?? '', /Bearer/);
  }
  assert.equal((await r.app.request('/mcp')).status, 401);
});

test('MCP : la liste des outils', async () => {
  const res = await rpc(rig({ mcpToken: TOKEN }), 'tools/list');
  assert.equal(res.status, 200);
  const tools = ((await res.json()) as any).result.tools as { name: string; description: string }[];
  assert.deepEqual(tools.map((t) => t.name).sort(), ['add_birthday', 'add_idea', 'list_gifts', 'list_people', 'upcoming_birthdays']);
  assert.ok(tools.every((t) => t.description.length > 20));
});

test('MCP, lecture : personnes, prochains anniversaires, cadeaux filtrés', async () => {
  const r = await family();
  assert.deepEqual((await call(r, 'list_people')).data.people, [
    { id: 1, name: 'Camille', relation: 'compagne', birthday: '1996-01-12', giftTracking: true, hidden: true, tastes: 'thé' },
    { id: 3, name: 'Hugo', relation: null, birthday: '--12-06', giftTracking: false, hidden: false, tastes: null },
    { id: 2, name: 'Marc', relation: null, birthday: '1960-12-20', giftTracking: true, hidden: false, tastes: null },
  ]);

  // 30 jours par défaut : Camille (dans 39 jours) n'y est pas.
  const soon = (await call(r, 'upcoming_birthdays')).data;
  assert.deepEqual([soon.today, soon.days], ['2026-12-04', 30]);
  assert.deepEqual(soon.birthdays, [
    { id: 3, name: 'Hugo', birthday: '--12-06', next: '2026-12-06', days: 2, age: null, giftTracking: false, gift: null },
    { id: 2, name: 'Marc', birthday: '1960-12-20', next: '2026-12-20', days: 16, age: 66, giftTracking: true, gift: 'none' },
  ]);
  const later = (await call(r, 'upcoming_birthdays', { days: 60 })).data.birthdays;
  // En mode masqué, on ne dit pas si son cadeau est prêt.
  assert.deepEqual(later.map((b: any) => [b.name, b.gift]), [['Hugo', null], ['Marc', 'none'], ['Camille', 'hidden']]);

  const marc = (await call(r, 'list_gifts', { person: 'marc' })).data;
  assert.equal(marc.currency, 'EUR');
  assert.deepEqual(marc.gifts, [
    { id: 3, people: ['Marc'], status: 'planned', occasion: 'christmas', year: 2026, date: '2026-12-25', title: 'Vinyle', price: 31, place: 'Disquaire', link: null, note: null, rating: null },
    { id: 4, people: ['Marc'], status: 'idea', occasion: null, year: null, date: null, title: 'Gants', price: null, place: null, link: null, note: 'taille L', rating: null },
  ]);
  assert.deepEqual((await call(r, 'list_gifts', { year: 2025 })).data.gifts.map((g: any) => [g.id, g.status]), [[1, 'given']]);
  const unknown = await call(r, 'list_gifts', { person: 'Personne' });
  assert.equal(unknown.isError, true);
  assert.match(unknown.text, /list_people/);
});

test('MCP : le mode masqué cache les cadeaux, sauf demande explicite', async () => {
  const r = await family();
  const masked = (await call(r, 'list_gifts', { person: 'Camille' })).data.gifts;
  assert.deepEqual(masked, [
    { id: 1, people: ['Camille'], status: 'given', occasion: 'christmas', year: 2025, date: '2025-12-25', hidden: true },
    { id: 2, people: ['Camille'], status: 'planned', occasion: 'birthday', year: 2027, date: '2027-01-12', hidden: true },
  ]);
  const shown = (await call(r, 'list_gifts', { person: '1', include_hidden: true })).data.gifts;
  assert.deepEqual(shown.map((g: any) => [g.title, g.price]), [['Liseuse', 139], ['Sac', 80]]);
});

test('MCP, écriture : add_idea passe par les règles des cadeaux', async () => {
  const r = await family();
  const idea = await call(r, 'add_idea', { person: 'MARC', title: ' Abonnement jazz ', price: 59.999, note: 'il en parle souvent', place: 'https://example.com/jazz' });
  assert.equal(idea.isError, false);
  assert.deepEqual(idea.data, { id: 5, people: ['Marc'], status: 'idea', occasion: null, year: null, date: null, title: 'Abonnement jazz', price: 60, place: null, link: 'https://example.com/jazz', note: 'il en parle souvent', rating: null, currency: 'EUR' });
  const state = (await r.get('/api/state')).body;
  assert.deepEqual(state.gifts.at(-1), { id: 5, title: 'Abonnement jazz', status: 'idea', occasion: null, year: null, date: null, price: 60, place: null, link: 'https://example.com/jazz', note: 'il en parle souvent', rating: null, customId: null, ownerId: 0, withIds: [], createdAt: state.gifts.at(-1).createdAt, personIds: [2] });

  const birthdayOnly = await call(r, 'add_idea', { person: 'Hugo', title: 'Livre' });
  assert.equal(birthdayOnly.isError, true);
  assert.match(birthdayOnly.text, /birthday only/);
  assert.equal((await call(r, 'add_idea', { person: 'Marc', title: '   ' })).isError, true);
  assert.equal((await call(r, 'add_idea', { person: 'Inconnu', title: 'Livre' })).isError, true);
  assert.equal((await r.get('/api/state')).body.gifts.length, 5);
});

test('MCP, écriture : add_birthday crée, complète ou laisse, sans doublon', async () => {
  const r = await family();
  await r.post('/api/people', { name: 'Léa' });
  assert.deepEqual((await call(r, 'add_birthday', { name: 'Inès', birthday: '--03-08' })).data, { result: 'created', person: { id: 5, name: 'Inès', birthday: '--03-08' } });
  assert.deepEqual((await call(r, 'add_birthday', { name: 'ines', birthday: '1992-03-08' })).data, { result: 'completed', person: { id: 5, name: 'Inès', birthday: '1992-03-08' } });
  assert.deepEqual((await call(r, 'add_birthday', { name: 'lea', birthday: '12-27' })).data, { result: 'completed', person: { id: 4, name: 'Léa', birthday: '--12-27' } });
  assert.deepEqual((await call(r, 'add_birthday', { name: 'Marc', birthday: '1960-12-21' })).data, { result: 'skipped', reason: 'different', person: { id: 2, name: 'Marc', birthday: '1960-12-20' } });
  const bad = await call(r, 'add_birthday', { name: 'Zoé', birthday: '31/12' });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /YYYY-MM-DD/);
  const people = (await call(r, 'list_people')).data.people;
  assert.deepEqual(people.map((p: any) => [p.name, p.giftTracking]), [['Camille', true], ['Hugo', false], ['Inès', false], ['Léa', true], ['Marc', true]]);
});
