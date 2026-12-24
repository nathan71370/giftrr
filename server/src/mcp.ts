// Le serveur MCP de Giftrr : un assistant y lit les personnes, les anniversaires et les cadeaux, et y note des idées.
//
// Aucune session : chaque requête HTTP reçoit un serveur et un transport neufs (mode « stateless » du transport
// Streamable HTTP, réponses en JSON), ce qui marche derrière un relais sans affinité ni mémoire partagée.
import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { ownerViewer } from './accounts.ts';
import { currencyOf, readState, type Ctx } from './app.ts';
import { importBirthdays, MAX_DAYS, upcomingBirthdays } from './birthdays.ts';
import { allCustoms } from './customs.ts';
import { draftGift, oneGift, writeGift } from './gifts.ts';
import { MESSAGES } from './messages.ts';
import { birthdayText, fold, giftDate, isGiven, tracked } from './occasions.ts';
import type { Gift, Person } from './types.ts';

/** Une erreur à montrer telle quelle à l'assistant. */
class ToolError extends Error {}

type Result = { content: { type: 'text'; text: string }[]; isError?: boolean };

/** Exécute une opération et traduit son résultat (ou son erreur) en réponse d'outil. */
function run(fn: () => unknown): Result {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(fn()) }] };
  } catch (e) {
    if (e instanceof ToolError) return { content: [{ type: 'text', text: e.message }], isError: true };
    throw e;
  }
}

const person = z.string().describe('Name of the person (case and accents are ignored), or their numeric id from list_people');
const birthday = z.string().describe('YYYY-MM-DD, or --MM-DD (also MM-DD) when the year of birth is unknown');

export function createMcpServer(ctx: Ctx): McpServer {
  const server = new McpServer({ name: 'giftrr', version: '1.0.0' });
  const m = MESSAGES.en;

  const find = (people: Person[], who: string): Person => {
    const p = people.find((x) => fold(x.name) === fold(who)) ?? (/^\d+$/.test(who.trim()) ? people.find((x) => x.id === Number(who)) : undefined);
    if (!p) throw new ToolError(`Nobody is called "${who}". Call list_people to see who is in the list.`);
    return p;
  };

  /** Un cadeau tel que l'assistant le lit. Masqué : ni titre, ni prix, ni lieu, ni lien, ni remarque, ni note. */
  const giftOut = (g: Gift, people: Person[], today: string, masked: boolean) => {
    // For an occasion of the owner's own ("Valentine's Day"), its name comes with the gift.
    const custom = g.customId === null ? undefined : allCustoms(ctx.db).find((c) => c.id === g.customId);
    const base = {
      id: g.id,
      people: people.filter((p) => g.personIds.includes(p.id)).map((p) => p.name),
      status: g.status === 'idea' ? 'idea' : isGiven(g, people, today) ? 'given' : 'planned',
      occasion: g.occasion, year: g.year, date: giftDate(g, people),
      ...(custom ? { occasion_name: custom.name } : {}),
    };
    return masked ? { ...base, hidden: true } : { ...base, title: g.title, price: g.price, place: g.place, link: g.link, note: g.note, rating: g.rating };
  };

  server.registerTool('list_people', {
    title: 'List people',
    description: 'Everyone in Giftrr, with their birthday ("YYYY-MM-DD", "--MM-DD" when the year is unknown, null when not filled in), their relationship and tastes. giftTracking false means "birthday only": the owner does not buy gifts for that person, so they have no gifts and no ideas. hidden true means the owner hides that person\'s gifts on screen.',
    annotations: { readOnlyHint: true },
  }, () => run(() => ({
    people: readState(ctx, ownerViewer(ctx.db)).people.map((p) => ({ id: p.id, name: p.name, relation: p.relation, birthday: birthdayText(p), giftTracking: p.giftTracking, hidden: p.hidden, tastes: p.tastes })),
  })));

  server.registerTool('upcoming_birthdays', {
    title: 'Upcoming birthdays',
    description: 'Birthdays coming up in the next `days` days (today included), nearest first, for everyone, with or without gift tracking. "next" is the date it falls on, "age" the age they turn (null when the year of birth is unknown). "gift" says what is ready for that birthday: "bought", "idea" (an idea is noted for it), "none", "hidden" (the person is in hidden mode), or null for a birthday-only person.',
    inputSchema: { days: z.number().int().min(0).max(MAX_DAYS).optional().describe('Size of the window in days, 30 by default') },
    annotations: { readOnlyHint: true },
  }, ({ days }) => run(() => {
    const state = readState(ctx, ownerViewer(ctx.db));
    const hidden = new Set(state.people.filter((p) => p.hidden).map((p) => p.id));
    const window = days ?? 30;
    return { today: state.today, days: window, birthdays: upcomingBirthdays(state, window).map((b) => (hidden.has(b.id) && b.gift !== null ? { ...b, gift: 'hidden' } : b)) };
  }));

  server.registerTool('list_gifts', {
    title: 'List gifts',
    description: 'Gifts and ideas, past and upcoming. status is "idea", "planned" (bought, not given yet) or "given"; occasion is "birthday", "christmas", "treat" (just because) or null for an idea with no occasion; a gift for an occasion the owner created (Valentine\'s Day, a wedding anniversary) is a "treat" that also carries occasion_name; rating is the score out of 10 given after the gift. Prices are in the returned currency. Filter with `person` and/or `year` (the year of the occasion: ideas with no occasion have none and are left out when a year is given). Gifts of a person in hidden mode come back without title, price, place, link, note or rating ("hidden": true) unless include_hidden is true: only ask for them when the owner wants to see them.',
    inputSchema: {
      person: person.optional(),
      year: z.number().int().optional().describe('Year of the occasion, for example 2026'),
      include_hidden: z.boolean().optional().describe('Also reveal the gifts of people in hidden mode; false by default'),
    },
    annotations: { readOnlyHint: true },
  }, ({ person: who, year, include_hidden: reveal }) => run(() => {
    const state = readState(ctx, ownerViewer(ctx.db));
    const only = who === undefined ? undefined : find(state.people, who);
    const shown = tracked(state);
    const hidden = new Set(reveal ? [] : state.people.filter((p) => p.hidden).map((p) => p.id));
    const gifts = shown.gifts
      .filter((g) => (!only || g.personIds.includes(only.id)) && (year === undefined || g.year === year))
      .map((g) => giftOut(g, shown.people, state.today, g.personIds.some((id) => hidden.has(id))));
    return { today: state.today, currency: state.currency, gifts };
  }));

  server.registerTool('add_idea', {
    title: 'Add a gift idea',
    description: 'Notes a gift idea in a person\'s idea box (no occasion, not bought). The person must have gift tracking on. Returns the idea as saved.',
    inputSchema: {
      person,
      title: z.string().describe('The gift, in a few words (120 characters at most)'),
      note: z.string().optional().describe('Why it is a good idea, a size, a colour…'),
      price: z.number().min(0).optional().describe('Estimated price, in the currency of list_gifts'),
      place: z.string().optional().describe('Where to buy it: the name of a shop'),
      link: z.string().optional().describe('Address of the product page (http or https URL)'),
    },
  }, ({ person: who, title, note, price, place, link }) => run(() => {
    const state = readState(ctx, ownerViewer(ctx.db));
    const p = find(state.people, who);
    // An address given as the place is the link.
    const placeIsLink = !link && !!place && /^https?:\/\/\S+$/i.test(place.trim());
    const d = draftGift({ title, personIds: [p.id], status: 'idea', note: note ?? null, price: price ?? null, place: placeIsLink ? null : place ?? null, link: placeIsLink ? place : link ?? null }, undefined, state.people, state.today, m, [], { me: ownerViewer(ctx.db).id, others: [] });
    if (typeof d === 'string') throw new ToolError(d);
    const saved = oneGift(ctx.db, writeGift(ctx.db, d, ctx.now()))!;
    return { ...giftOut(saved, state.people, state.today, false), currency: currencyOf(ctx) };
  }));

  server.registerTool('add_birthday', {
    title: 'Add a birthday',
    description: 'Records a birthday. An unknown name creates a birthday-only person (no gift tracking). A name already in the list (case and accents ignored) is never duplicated: the birthday is only filled in when it is missing (or its year, when day and month match). result is "created", "completed" or "skipped" (reason "already_set": same birthday; "different": the person has another birthday, which is kept).',
    inputSchema: { name: z.string().describe('Name of the person (60 characters at most)'), birthday },
  }, ({ name, birthday: date }) => run(() => {
    const r = importBirthdays(ctx.db, [{ name, birthday: date }], ctx.now());
    if (r.created[0]) return { result: 'created', person: r.created[0] };
    if (r.completed[0]) return { result: 'completed', person: r.completed[0] };
    const s = r.skipped[0];
    if (s.reason === 'invalid_name') throw new ToolError(m.personName);
    if (s.reason === 'invalid_birthday') throw new ToolError(`"${date}" is not a valid birthday. Use YYYY-MM-DD, or --MM-DD without the year.`);
    return { result: 'skipped', reason: s.reason, person: { id: s.id, name: s.name, birthday: s.birthday } };
  }));

  return server;
}

export function tokenMatches(header: string | null, expected: string): boolean {
  const match = header?.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const given = Buffer.from(match[1].trim());
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Point d'entrée HTTP : vérifie le jeton, puis confie la requête au transport MCP. Sans jeton configuré, le MCP est éteint. */
export async function handleMcpRequest(req: Request, ctx: Ctx, token: string | undefined): Promise<Response> {
  const expected = token?.trim();
  if (!expected) return Response.json({ error: 'MCP is off: set MCP_TOKEN.' }, { status: 503 });
  if (!tokenMatches(req.headers.get('authorization'), expected)) {
    return Response.json({ error: 'Missing or invalid MCP token.' }, { status: 401, headers: { 'www-authenticate': 'Bearer realm="giftrr"' } });
  }
  const server = createMcpServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } finally {
    // Les réponses sont déjà construites (JSON, pas de flux) : on libère tout de suite.
    void server.close().catch(() => {});
  }
}
