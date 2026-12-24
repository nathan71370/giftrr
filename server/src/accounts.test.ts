import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { as, rig, testSignIn } from './apptest.ts';
import { openDb } from './db.ts';

const TOKEN = 'a-long-token-for-the-tests';
const titles = (state: { gifts: { title: string }[] }) => state.gifts.map((g) => g.title).sort();

/**
 * A household noted without accounts (Sam, Mum, Dad, with gifts, a budget, a received gift), then sign-in comes:
 * Alex (admin) signs in first, then Sam.
 */
async function household() {
  const before = rig();
  const sam = (await before.post('/api/people', { name: 'Sam', birthDay: 9, birthMonth: 1 })).body.id as number;
  const mum = (await before.post('/api/people', { name: 'Mum', birthDay: 14, birthMonth: 6 })).body.id as number;
  const dad = (await before.post('/api/people', { name: 'Dad' })).body.id as number;
  await before.post('/api/gifts', { title: 'Necklace', personIds: [sam], status: 'bought', occasion: 'christmas', year: 2026, price: 200 });
  const spa = (await before.post('/api/gifts', { title: 'Spa break', personIds: [mum, dad], status: 'bought', occasion: 'christmas', year: 2026, price: 300 })).body.id as number;
  await before.post('/api/gifts', { title: 'Scarf', personIds: [mum], status: 'idea' });
  await before.post('/api/budgets', { budgets: [{ personId: sam, occasion: 'christmas', amount: 250 }] });
  await before.post('/api/received', { title: 'Watch', personIds: [sam], occasion: 'christmas', year: 2025 });
  const r = rig({ db: before.db, signIn: testSignIn, mcpToken: TOKEN });
  const alex = as(r, '1:admin', 'Alex');
  const partner = as(r, '2', 'Sam');
  return { r, alex, partner, sam, mum, dad, spa };
}

test('without a session, nothing answers but the open paths', async () => {
  const { r } = await household();
  for (const path of ['/api/state', '/api/export', '/api/ideas/1', '/api/birthdays']) assert.equal((await r.get(path)).status, 401, path);
  assert.equal((await r.post('/api/gifts', { title: 'x', personIds: [1] })).status, 401);
  assert.equal((await r.patch('/api/me', { personId: 1 })).status, 401);
  assert.equal((await r.get('/api/health')).status, 200);
});

test('the first admin to sign in receives what was noted before; someone else starts with the people only', async () => {
  const { alex, partner, sam } = await household();
  // Sam comes first: she is not an admin, nothing becomes hers.
  const hers = (await partner.get('/api/state')).body;
  assert.deepEqual([hers.gifts, hers.budgets, hers.received], [[], [], []]);
  assert.deepEqual(hers.people.map((p: { name: string }) => p.name), ['Dad', 'Mum', 'Sam']);
  assert.deepEqual(hers.me, { id: 1, name: 'Sam', admin: false, personId: null, accountHref: '/auth/account' });

  const his = (await alex.get('/api/state')).body;
  assert.deepEqual(titles(his), ['Necklace', 'Scarf', 'Spa break']);
  assert.deepEqual(his.budgets, [{ personId: sam, occasion: 'christmas', amount: 250 }]);
  assert.deepEqual(his.received.map((x: { title: string }) => x.title), ['Watch']);
  assert.deepEqual(his.accounts, [{ id: 1, name: 'Sam' }]);
  assert.equal(his.me.admin, true);
  // Still nothing for her, and a second admin would not take them either.
  assert.deepEqual((await partner.get('/api/state')).body.gifts, []);
  assert.deepEqual((await as((await household()).r, '9:admin').get('/api/state')).body.gifts.length, 3);
});

test('a gift made with someone: they see it and can change it, the rest stays private', async () => {
  const { alex, partner, spa, mum } = await household();
  await partner.get('/api/state');
  const her = (await alex.get('/api/state')).body.accounts[0].id as number;
  const shared = await alex.patch(`/api/gifts/${spa}`, { withIds: [her] });
  assert.deepEqual(shared.body.withIds, [her]);

  assert.deepEqual(titles((await partner.get('/api/state')).body), ['Spa break']);
  // She changes the price; she cannot change who it is made with, nor reach a gift that is not hers.
  const changed = await partner.patch(`/api/gifts/${spa}`, { price: 320, withIds: [] });
  assert.deepEqual([changed.status, changed.body.price, changed.body.withIds], [200, 320, [her]]);
  assert.equal((await partner.patch('/api/gifts/1', { title: 'Seen' })).status, 404);
  assert.equal((await partner.del('/api/gifts/1')).status, 404);
  assert.equal((await partner.del('/api/gifts/3')).status, 404);

  // Her own gifts are hers alone, and she can make one with him.
  const own = (await partner.post('/api/gifts', { title: 'Book', personIds: [mum] })).body;
  assert.equal(own.ownerId, her);
  assert.deepEqual(titles((await alex.get('/api/state')).body), ['Necklace', 'Scarf', 'Spa break']);
  const him = (await partner.get('/api/state')).body.accounts[0].id as number;
  assert.equal((await partner.post('/api/gifts', { title: 'Trip', personIds: [mum], withIds: [him] })).status, 200);
  assert.ok(titles((await alex.get('/api/state')).body).includes('Trip'));
  // Not with an account that does not exist, nor with oneself.
  assert.equal((await partner.post('/api/gifts', { title: 'x', personIds: [mum], withIds: [99] })).status, 400);
  assert.equal((await partner.post('/api/gifts', { title: 'x', personIds: [mum], withIds: [her] })).status, 400);
  // Unshared, it leaves her list.
  await alex.patch(`/api/gifts/${spa}`, { withIds: [] });
  assert.deepEqual(titles((await partner.get('/api/state')).body), ['Book', 'Trip']);
});

test('"this is me": a gift for oneself never shows, even one made with oneself', async () => {
  const { alex, partner, sam, mum } = await household();
  await partner.get('/api/state');
  const her = (await alex.get('/api/state')).body.accounts[0].id as number;
  // A mistake: the necklace for Sam is marked as made with her.
  await alex.patch('/api/gifts/1', { withIds: [her] });
  assert.deepEqual(titles((await partner.get('/api/state')).body), ['Necklace']);
  const linked = await partner.patch('/api/me', { personId: sam });
  assert.equal(linked.body.me.personId, sam);
  assert.deepEqual(linked.body.gifts, []);
  assert.equal((await partner.patch('/api/gifts/1', { title: 'Seen' })).status, 404);
  // Nobody else can be that person; she can be someone else, or nobody.
  assert.equal((await alex.patch('/api/me', { personId: sam })).status, 400);
  assert.equal((await partner.patch('/api/me', { personId: 99 })).status, 404);
  assert.equal((await partner.patch('/api/me', { personId: mum })).body.me.personId, mum);
  assert.equal((await partner.patch('/api/me', { personId: null })).body.me.personId, null);
  assert.equal((await rig().patch('/api/me', { personId: 1 })).status, 404);
});

test('budgets, saved ideas and received gifts are one\'s own', async () => {
  const { r, alex, partner, sam, mum } = await household();
  await alex.get('/api/state');
  await partner.post('/api/budgets', { budgets: [{ personId: mum, occasion: 'christmas', amount: 40 }] });
  assert.deepEqual((await partner.get('/api/state')).body.budgets, [{ personId: mum, occasion: 'christmas', amount: 40 }]);
  assert.deepEqual((await alex.get('/api/state')).body.budgets, [{ personId: sam, occasion: 'christmas', amount: 250 }]);

  await partner.post('/api/received', { title: 'Ring', personIds: [mum] });
  assert.deepEqual((await alex.get('/api/state')).body.received.map((x: { title: string }) => x.title), ['Watch']);
  assert.deepEqual((await partner.get('/api/state')).body.received.map((x: { title: string }) => x.title), ['Ring']);
  const watch = (await alex.get('/api/state')).body.received[0].id;
  assert.equal((await partner.patch(`/api/received/${watch}`, { title: 'Seen' })).status, 404);
  assert.equal((await partner.del(`/api/received/${watch}`)).status, 404);

  // The AI only hears about the gifts of the one who asks, and its ideas stay with them.
  let heard = '';
  const ai = rig({ db: r.db, signIn: testSignIn, ideas: { suggest: async (p) => { heard = p.user; return { ideas: [{ title: 'Earrings', why: 'x', price: 50 }] }; } } });
  await as(ai, '1:admin', 'Alex').post('/api/ideas', { personId: sam });
  assert.match(heard, /Necklace/);
  await as(ai, '2', 'Sam').post('/api/ideas', { personId: sam });
  assert.doesNotMatch(heard, /Necklace/);
  await as(ai, '2', 'Sam').del(`/api/ideas/${sam}`);
  assert.equal((await as(ai, '2', 'Sam').get(`/api/ideas/${sam}`)).body.ideas.length, 0);
  assert.equal((await as(ai, '1:admin', 'Alex').get(`/api/ideas/${sam}`)).body.ideas.length, 1);
});

test('removing a person: refused when another account has gifts for them or is that person', async () => {
  const { alex, partner, sam, mum, dad } = await household();
  await alex.get('/api/state');
  const refused = await partner.del(`/api/people/${mum}`);
  assert.equal(refused.status, 400);
  assert.match(refused.body.message, /autre compte/);
  await partner.patch('/api/me', { personId: sam });
  assert.equal((await alex.del(`/api/people/${sam}`)).status, 400);
  // Dad only has the spa break, shared with Mum: Alex, who noted it, can remove him.
  assert.equal((await partner.del(`/api/people/${dad}`)).status, 400);
  assert.equal((await alex.del(`/api/people/${dad}`)).status, 200);
});

test('the birthdays list: closed without a session, open with the MCP token or when asked so; it shows what the owner sees', async () => {
  const { r, alex, partner } = await household();
  await alex.get('/api/state');
  assert.equal((await r.get('/api/birthdays')).status, 401);
  const withToken = await r.call('GET', '/api/birthdays', undefined, { authorization: `Bearer ${TOKEN}` });
  assert.equal(withToken.status, 200);
  assert.equal((await r.call('GET', '/api/birthdays', undefined, { authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await r.call('POST', '/api/birthdays/import', [{ name: 'Zoé', birthday: '--03-02' }], { authorization: `Bearer ${TOKEN}` })).status, 401);
  // Alex has an idea for Mum's birthday; Sam, signed in, has nothing for it.
  await alex.post('/api/gifts', { title: 'Shears', personIds: [2], status: 'idea', occasion: 'birthday', year: 2027 });
  const open = rig({ db: r.db, signIn: testSignIn, birthdaysPublic: true });
  const gift = (res: { body: { birthdays: { name: string; gift: string }[] } }) => res.body.birthdays.find((b) => b.name === 'Mum')!.gift;
  assert.equal(gift(await open.get('/api/birthdays')), 'idea');
  assert.equal(gift(await partner.get('/api/birthdays')), 'none');
  assert.equal((await open.get('/api/state')).status, 401);
  assert.equal((await open.post('/api/birthdays/import', [{ name: 'Zoé', birthday: '--03-02' }])).status, 401);
});

test('a database from before accounts: budgets and saved ideas become the owner\'s, and nothing is lost', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'giftrr-')), 'giftrr.db');
  const old = new DatabaseSync(path);
  old.exec(`
    CREATE TABLE people (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, birth_day INTEGER, birth_month INTEGER, birth_year INTEGER, relation TEXT, tastes TEXT, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, gift_tracking INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, status TEXT NOT NULL, occasion TEXT, year INTEGER, date TEXT, price REAL, place TEXT, link TEXT, note TEXT, rating REAL, created_at INTEGER NOT NULL, custom_id INTEGER);
    CREATE TABLE gift_people (gift_id INTEGER NOT NULL, person_id INTEGER NOT NULL, PRIMARY KEY (gift_id, person_id));
    CREATE TABLE budgets (person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, occasion TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (person_id, occasion));
    CREATE TABLE suggestions (person_id INTEGER PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE, occasion TEXT, budget REAL, hint TEXT, ideas TEXT NOT NULL, created_at INTEGER NOT NULL);
    INSERT INTO people (name, created_at) VALUES ('Camille', 0);
    INSERT INTO gifts (title, status, created_at) VALUES ('Teapot', 'idea', 0);
    INSERT INTO gift_people VALUES (1, 1);
    INSERT INTO budgets VALUES (1, 'christmas', 80);
    INSERT INTO suggestions VALUES (1, NULL, NULL, NULL, '[{"title":"Mug","why":"","price":null}]', 5);
  `);
  old.close();
  const db = openDb(path);
  assert.deepEqual({ ...db.prepare('SELECT account_id, person_id, occasion, amount FROM budgets').get() }, { account_id: 0, person_id: 1, occasion: 'christmas', amount: 80 });
  assert.deepEqual({ ...db.prepare('SELECT account_id, person_id, created_at FROM suggestions').get() }, { account_id: 0, person_id: 1, created_at: 5 });
  assert.deepEqual({ ...db.prepare('SELECT title, owner_id FROM gifts').get() }, { title: 'Teapot', owner_id: 0 });
  // Opening it again changes nothing.
  db.close();
  assert.equal((openDb(path).prepare('SELECT COUNT(*) AS n FROM budgets').get() as { n: number }).n, 1);
});

test('MCP: the assistant reads and writes as the owner', async () => {
  const { r, alex, partner, mum } = await household();
  await partner.post('/api/gifts', { title: 'Her secret', personIds: [mum] });
  await alex.get('/api/state');
  const rpc = async (name: string, args: unknown) => {
    const res = await r.app.request('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
    return JSON.parse((await res.json() as { result: { content: { text: string }[] } }).result.content[0].text);
  };
  const listed = await rpc('list_gifts', {});
  assert.deepEqual(listed.gifts.map((g: { title: string }) => g.title).sort(), ['Necklace', 'Scarf', 'Spa break']);
  await rpc('add_idea', { person: 'Mum', title: 'Tea' });
  assert.ok(titles((await alex.get('/api/state')).body).includes('Tea'));
  assert.ok(!titles((await partner.get('/api/state')).body).includes('Tea'));
});
