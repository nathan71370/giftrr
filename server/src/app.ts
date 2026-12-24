import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import type { DatabaseSync } from 'node:sqlite';
import { registerBirthdays } from './birthdays.ts';
import { allBudgets, registerBudgets } from './budgets.ts';
import { allCustoms, registerCustoms } from './customs.ts';
import { allGifts, registerGifts } from './gifts.ts';
import { registerIdeas, type IdeaMaker } from './ideas.ts';
import { handleMcpRequest } from './mcp.ts';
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
}

/** Ce que reçoivent les modules de routes. */
export type Ctx = { db: DatabaseSync; now: () => number; /** la date du jour, AAAA-MM-JJ, dans le fuseau choisi */ today: () => string; ideas?: IdeaMaker; /** devise de départ */ currency: string };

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

export function readState(ctx: Ctx): State {
  return { people: allPeople(ctx.db), gifts: allGifts(ctx.db), budgets: allBudgets(ctx.db), customs: allCustoms(ctx.db), received: allReceived(ctx.db), today: ctx.today(), ai: !!ctx.ideas, currency: currencyOf(ctx) };
}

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
  const ctx: Ctx = { db, now, today: () => todayIn(now(), timeZone), ideas: opts.ideas, currency: validCurrency(opts.currency) ? opts.currency : DEFAULT_CURRENCY };
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));

  // Pas de connexion : la seule protection est le réseau. On refuse au moins
  // qu'une autre page web écrive ici depuis le navigateur de l'utilisateur.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && crossSite(c)) return fail(c, 403, 'origine_refusee', messagesFor(c).crossSite);
    await next();
  });

  app.get('/api/state', (c) => c.json(readState(ctx)));
  app.get('/api/export', (c) => {
    const s = readState(ctx);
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

  // Le serveur MCP : les mêmes données, pour un assistant. Protégé par son jeton, contrairement au reste.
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
