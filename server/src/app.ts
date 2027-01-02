import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import type { DatabaseSync } from 'node:sqlite';
import { accountFor, allAccounts, ownerViewer, personOf, setViewer, viewerOf, type SignIn, type Viewer } from './accounts.ts';
import { registerBirthdays } from './birthdays.ts';
import { allBudgets, registerBudgets } from './budgets.ts';
import { allCustoms, registerCustoms } from './customs.ts';
import { giftsFor, registerGifts } from './gifts.ts';
import { registerIdeas, type IdeaMaker } from './ideas.ts';
import { handleMcpRequest, tokenMatches } from './mcp.ts';
import { messagesFor } from './messages.ts';
import { DEFAULT_TIME_ZONE, todayIn } from './occasions.ts';
import { allPeople, registerPeople } from './people.ts';
import { allReceived, registerReceived } from './received.ts';
import { DEFAULT_CURRENCY, validCurrency, type State } from './types.ts';

export interface AppOptions {
  db: DatabaseSync;
  staticDir?: string;
  now?: () => number;
  /** l'IA à idées ; absente sans clé */
  ideas?: IdeaMaker;
  /** fuseau qui décide de « aujourd'hui » (nom IANA) ; Europe/Paris par défaut */
  timeZone?: string;
  /** devise de départ, tant que personne ne l'a changée dans l'appli ; EUR par défaut */
  currency?: string;
  /** jeton du serveur MCP (`Authorization: Bearer …`) ; sans lui, /mcp répond 503 */
  mcpToken?: string;
  /** sign-in through a provider: one account per person. Absent: no login, the network is the only protection */
  signIn?: SignIn;
  /** with sign-in on, keep `GET /api/birthdays` readable without a session, for a calendar or a script on the same network */
  birthdaysPublic?: boolean;
  /** where the home button of the header leads (a start page listing the apps); no button without it */
  homeHref?: string;
}

/** Ce que reçoivent les modules de routes. */
export type Ctx = { db: DatabaseSync; now: () => number; /** la date du jour, AAAA-MM-JJ, dans le fuseau choisi */ today: () => string; ideas?: IdeaMaker; /** devise de départ */ currency: string; /** sign-in is on: one account per person */ accounts: boolean; /** address of the account page at the sign-in provider */ accountHref: string | null; /** where the home button of the header leads */ homeHref: string | null };

export const fail = (c: Context, status: 400 | 403 | 404 | 502 | 503, error: string, message?: string) => c.json({ error, message: message ?? error }, status);

export async function body(c: Context): Promise<Record<string, unknown>> {
  try {
    const b: unknown = await c.req.json();
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Texte libre facultatif : rogné, vide = absent, coupé à `max`. */
export const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** La devise choisie dans l'appli, sinon celle du serveur. */
export function currencyOf(ctx: Ctx): string {
  const row = ctx.db.prepare("SELECT value FROM settings WHERE key = 'currency'").get() as { value: string } | undefined;
  return row && validCurrency(row.value) ? row.value : ctx.currency;
}

/** Everything one account sees: people and occasions are shared, gifts, budgets and received gifts are its own (see accounts.ts). */
export function readState(ctx: Ctx, viewer: Viewer): State {
  const me = viewer.id;
  return {
    people: allPeople(ctx.db), gifts: giftsFor(ctx.db, me), budgets: allBudgets(ctx.db, me), customs: allCustoms(ctx.db), received: allReceived(ctx.db, me),
    today: ctx.today(), ai: !!ctx.ideas, currency: currencyOf(ctx),
    me: ctx.accounts ? { id: me, name: viewer.name, admin: viewer.admin, personId: personOf(ctx.db, me), accountHref: ctx.accountHref } : null,
    homeHref: ctx.homeHref,
    accounts: ctx.accounts ? allAccounts(ctx.db).filter((a) => a.id !== me) : [],
  };
}

/** Served without a session when sign-in is on: what a browser fetches before or outside the app, and what checks access itself. */
const openPath = (path: string): boolean =>
  path === '/api/health' || path === '/mcp' || path === '/api/birthdays' || path === '/manifest.webmanifest' || path === '/sw.js' || path === '/offline.html' || path.startsWith('/icons/') || path.startsWith('/assets/');

/**
 * Vrai si la demande vient d'une page d'un autre site. Le navigateur le dit lui-même (Sec-Fetch-Site),
 * ce qui reste juste derrière un relais ; à défaut, on compare l'origine à l'hôte demandé.
 */
function crossSite(c: Context): boolean {
  const site = c.req.header('sec-fetch-site');
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = c.req.header('origin');
  if (!origin) return false;
  try {
    const host = new URL(origin).host;
    return host !== c.req.header('host') && host !== c.req.header('x-forwarded-host');
  } catch {
    return true;
  }
}

export function createApp(opts: AppOptions): Hono {
  const { db, staticDir, now = () => Date.now() } = opts;
  const timeZone = opts.timeZone ?? DEFAULT_TIME_ZONE;
  const ctx: Ctx = { db, now, today: () => todayIn(now(), timeZone), ideas: opts.ideas, currency: validCurrency(opts.currency) ? opts.currency : DEFAULT_CURRENCY, accounts: !!opts.signIn, accountHref: opts.signIn?.accountHref ?? null, homeHref: opts.homeHref ?? null };
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));

  // Sign-in, when it is set up: its own routes (/auth/*), then nobody goes further without a session, except on the open paths.
  if (opts.signIn) app.use('*', opts.signIn.middleware(openPath));

  // Sans connexion, la seule protection est le réseau. Dans tous les cas on refuse
  // qu'une autre page web écrive ici depuis le navigateur de l'utilisateur.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && crossSite(c)) return fail(c, 403, 'origine_refusee', messagesFor(c).crossSite);
    await next();
  });

  // Who the request acts as: the account that signed in, or the owner when there is no sign-in.
  app.use('/api/*', async (c, next) => {
    const who = opts.signIn?.identify(c);
    if (who) setViewer(c, accountFor(db, who, now()));
    else if (!opts.signIn) setViewer(c, ownerViewer(db));
    // The list of birthdays, for a calendar or a script: open if asked so, or with the MCP token. It shows what the owner sees.
    else if (c.req.path === '/api/birthdays' && c.req.method === 'GET' && (opts.birthdaysPublic || (!!opts.mcpToken?.trim() && tokenMatches(c.req.header('authorization') ?? null, opts.mcpToken.trim())))) setViewer(c, ownerViewer(db));
    else return c.json({ error: 'signed_out', message: messagesFor(c).signedOut, loginUrl: '/auth/login' }, 401);
    await next();
  });

  app.get('/api/state', (c) => c.json(readState(ctx, viewerOf(c))));
  // "This person of the list is me" (or nobody, with null): the gifts for that person are then never shown to this account.
  app.patch('/api/me', async (c) => {
    if (!ctx.accounts) return fail(c, 404, 'introuvable', messagesFor(c).notFound);
    const me = viewerOf(c);
    const personId = (await body(c)).personId ?? null;
    if (personId !== null) {
      const row = Number.isInteger(personId) ? (db.prepare('SELECT account_id AS a FROM people WHERE id = ?').get(personId as number) as { a: number | null } | undefined) : undefined;
      if (!row) return fail(c, 404, 'introuvable', messagesFor(c).personGone);
      if (row.a !== null && row.a !== me.id) return fail(c, 400, 'invalide', messagesFor(c).meTaken);
    }
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE people SET account_id = NULL WHERE account_id = ?').run(me.id);
      if (personId !== null) db.prepare('UPDATE people SET account_id = ? WHERE id = ?').run(me.id, personId as number);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return c.json(readState(ctx, me));
  });
  app.get('/api/export', (c) => {
    const s = readState(ctx, viewerOf(c));
    c.header('Content-Disposition', `attachment; filename="giftrr-${s.today}.json"`);
    return c.json({ exportedAt: new Date(now()).toISOString(), currency: s.currency, people: s.people, gifts: s.gifts, budgets: s.budgets, customs: s.customs, received: s.received });
  });
  // Changer de devise ne convertit rien : seuls le symbole et l'écriture des prix changent.
  app.patch('/api/settings', async (c) => {
    const b = await body(c);
    if (!validCurrency(b.currency)) return fail(c, 400, 'invalide', messagesFor(c).currency);
    db.prepare("INSERT INTO settings (key, value) VALUES ('currency', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(b.currency);
    return c.json({ currency: currencyOf(ctx) });
  });
  registerPeople(app, ctx);
  registerGifts(app, ctx);
  registerIdeas(app, ctx);
  registerBirthdays(app, ctx);
  registerBudgets(app, ctx);
  registerCustoms(app, ctx);
  registerReceived(app, ctx);
  app.all('/api/*', (c) => c.json({ error: 'introuvable', message: messagesFor(c).notFound }, 404));

  // Le serveur MCP : les données du propriétaire, pour un assistant. Protégé par son propre jeton.
  app.all('/mcp', (c) => handleMcpRequest(c.req.raw, ctx, opts.mcpToken));

  if (staticDir) {
    /** Sert des fichiers de `staticDir` en imposant leur politique de cache. */
    const files = (o: { path?: string }, pick: (path: string) => string | null): MiddlewareHandler => {
      const serve = serveStatic({ root: staticDir, ...o });
      return async (c, next) => {
        const res = await serve(c, next);
        const out = res ?? c.res;
        const policy = out.ok ? pick(o.path ?? c.req.path) : null;
        if (policy) out.headers.set('Cache-Control', policy);
        return res;
      };
    };
    const isPage = (path: string) => path === '/' || path.endsWith('.html') || !/\.[a-z0-9]+$/i.test(path);
    for (const path of ['/manifest.webmanifest', '/sw.js']) app.use(path, files({}, () => 'no-cache'));
    app.use('/assets/*', files({}, () => 'public, max-age=31536000, immutable'));
    app.use('/*', files({}, (path) => (isPage(path) ? 'no-cache' : null)));
    app.get('/*', files({ path: 'index.html' }, () => 'no-cache'));
  }
  return app;
}
