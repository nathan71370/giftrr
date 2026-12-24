// L'IA à idées : un LLM « compatible OpenAI » (Groq par défaut) ou Claude par l'API Anthropic, au choix.
// Le serveur compose la demande à partir de l'historique, puis ne garde de la réponse que ce qui est exploitable.
import Anthropic from '@anthropic-ai/sdk';
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { viewerOf } from './accounts.ts';
import { body, fail, readState, text, type Ctx } from './app.ts';
import { ageAt, fold, giftDate, isGiven, listNames } from './occasions.ts';
import { langOf, MESSAGES } from './messages.ts';
import { DEFAULT_CURRENCY, OCCASIONS, type Idea, type IdeaRequest, type Lang, type Occasion, type SavedIdeas, type State } from './types.ts';

export interface IdeaMaker {
  /** Renvoie la réponse du modèle, déjà décodée du JSON si possible. Lève en cas de panne. */
  suggest(prompt: { system: string; user: string }): Promise<unknown>;
}

export const MAX_IDEAS = 6;

type Line = { title: string; year: number | null; sharedWith: string; rating: number | null };
/** Tout le texte envoyé au modèle, par langue. */
const PROMPT = {
  fr: {
    occasion: { birthday: 'son anniversaire', christmas: 'Noël', treat: 'le plaisir d’offrir, sans occasion particulière' } as Record<Occasion, string>,
    line: (l: Line) => [l.title, l.year ? String(l.year) : '', l.sharedWith ? `commun avec ${l.sharedWith}` : '', l.rating !== null ? `noté ${l.rating}/10` : ''].filter(Boolean).join(', '),
    person: (name: string, age: number | null, relation: string | null) => `Personne : ${name}${age !== null ? `, ${age} ans dans l'année` : ''}${relation ? ` (${relation})` : ''}.`,
    tastes: (t: string | null) => (t ? `Ce que je sais de ses goûts : ${t}` : 'Je n’ai rien noté sur ses goûts.'),
    given: (lines: string) => (lines ? `Cadeaux déjà offerts (une note haute = ça a plu, une note basse = à éviter) :\n${lines}` : 'Aucun cadeau offert pour l’instant.'),
    waiting: (lines: string) => `Déjà prévu ou en idée, à ne pas reproposer :\n${lines}`,
    forOccasion: (o: string | null) => `Occasion : ${o ?? 'non précisée'}.`,
    budget: (b: number | undefined, currency: string) => (b ? `Budget : ${b} ${currency} au maximum par idée.` : 'Pas de budget fixé : reste raisonnable.'),
    hint: (h: string) => `Ma demande : ${h}`,
    system: (today: string, currency: string) => `Tu aides quelqu'un à trouver des idées de cadeaux pour un proche. Nous sommes le ${today}.
Réponds uniquement par un objet JSON, sans texte autour : {"ideas":[{"title":"…","why":"…","price":0}]}
- 8 idées concrètes, variées, qu'on peut acheter facilement (un objet ou une expérience précise, pas une catégorie vague).
- "title" : le cadeau, en moins de 60 caractères. "why" : une phrase qui relie l'idée à ce que tu sais de la personne. "price" : prix estimé en ${currency} (code de devise), nombre entier.
- Appuie-toi sur ses goûts et sur les cadeaux bien notés ; évite ce qui ressemble aux cadeaux mal notés.
- Ne repropose aucun cadeau déjà offert, prévu ou en idée. N'invente rien sur la personne.
- Respecte le budget s'il est donné. Écris en français, en tutoyant.`,
  },
  en: {
    occasion: { birthday: 'their birthday', christmas: 'Christmas', treat: 'just because, no particular occasion' } as Record<Occasion, string>,
    line: (l: Line) => [l.title, l.year ? String(l.year) : '', l.sharedWith ? `shared with ${l.sharedWith}` : '', l.rating !== null ? `scored ${l.rating}/10` : ''].filter(Boolean).join(', '),
    person: (name: string, age: number | null, relation: string | null) => `Person: ${name}${age !== null ? `, turning ${age} this year` : ''}${relation ? ` (${relation})` : ''}.`,
    tastes: (t: string | null) => (t ? `What I know about their tastes: ${t}` : 'I have no notes about their tastes.'),
    given: (lines: string) => (lines ? `Gifts already given (a high score = they liked it, a low score = avoid):\n${lines}` : 'No gift given so far.'),
    waiting: (lines: string) => `Already planned or kept as an idea, do not suggest again:\n${lines}`,
    forOccasion: (o: string | null) => `Occasion: ${o ?? 'not specified'}.`,
    budget: (b: number | undefined, currency: string) => (b ? `Budget: ${b} ${currency} at most per idea.` : 'No set budget: stay reasonable.'),
    hint: (h: string) => `My request: ${h}`,
    system: (today: string, currency: string) => `You help someone find gift ideas for a person close to them. Today is ${today}.
Answer with a JSON object only, no text around it: {"ideas":[{"title":"…","why":"…","price":0}]}
- 8 concrete, varied ideas that are easy to buy (a specific item or experience, not a vague category).
- "title": the gift, in under 60 characters. "why": one sentence linking the idea to what you know about the person. "price": estimated price in ${currency} (currency code), a whole number.
- Build on their tastes and on the highly scored gifts; avoid anything close to the poorly scored ones.
- Never suggest a gift already given, planned or kept as an idea. Do not make anything up about the person.
- Stick to the budget if there is one. Write in English, in a friendly tone.`,
  },
};

export function buildPrompt(req: IdeaRequest, { people, gifts, today, currency = DEFAULT_CURRENCY }: Pick<State, 'people' | 'gifts' | 'today'> & { currency?: string }, lang: Lang = 'en'): { system: string; user: string } {
  const t = PROMPT[lang];
  const p = people.find((x) => x.id === req.personId)!;
  const mine = gifts.filter((g) => g.personIds.includes(p.id));
  const others = (ids: number[]) => listNames(people.filter((x) => x.id !== p.id && ids.includes(x.id)).map((x) => x.name), lang);
  const line = (g: (typeof mine)[number]) => `- ${t.line({ title: g.title, year: g.year, sharedWith: g.personIds.length > 1 ? others(g.personIds) : '', rating: g.rating })}`;
  const given = mine.filter((g) => isGiven(g, people, today)).sort((a, b) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? ''));
  const waiting = mine.filter((g) => !isGiven(g, people, today));
  const user = [
    t.person(p.name, ageAt(p, Number(today.slice(0, 4))), p.relation),
    t.tastes(p.tastes),
    t.given(given.map(line).join('\n')),
    waiting.length ? t.waiting(waiting.map(line).join('\n')) : '',
    t.forOccasion(req.occasion ? t.occasion[req.occasion] : null),
    t.budget(req.budget, currency),
    req.hint ? t.hint(req.hint) : '',
  ].filter(Boolean).join('\n\n');
  return { system: t.system(today, currency), user };
}

/** Ne garde d'une réponse que les idées exploitables, sans doublon ni cadeau déjà connu. Ne lève jamais. */
export function cleanIdeas(raw: unknown, existingTitles: string[]): Idea[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { ideas?: unknown }).ideas) ? (raw as { ideas: unknown[] }).ideas : [];
  const seen = new Set(existingTitles.map(fold));
  const out: Idea[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const title = text(r.title, 80);
    if (!title || seen.has(fold(title))) continue;
    seen.add(fold(title));
    const price = typeof r.price === 'number' && Number.isFinite(r.price) && r.price >= 0 ? Math.round(r.price) : null;
    out.push({ title, why: text(r.why, 200) ?? '', price });
    if (out.length === MAX_IDEAS) break;
  }
  return out;
}

export interface LlmOptions {
  /** ex. https://api.groq.com/openai/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createLlmIdeaMaker({ baseUrl, apiKey, model, fetch: f = fetch, timeoutMs = 20_000 }: LlmOptions): IdeaMaker {
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  return {
    async suggest({ system, user }) {
      const res = await f(url, {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, temperature: 0.9, max_tokens: 1500, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      });
      if (!res.ok) throw new Error(`the LLM answered ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content ?? '';
      try { return JSON.parse(content); } catch { return null; }
    },
  };
}

export interface AnthropicOptions {
  apiKey: string;
  /** ex. claude-opus-5-5, claude-haiku-5-5 */
  model: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Le format imposé à Claude : la réponse est forcément ce JSON-là. */
const IDEAS_SCHEMA = {
  type: 'object',
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, why: { type: 'string' }, price: { type: 'integer' } },
        required: ['title', 'why', 'price'],
        additionalProperties: false,
      },
    },
  },
  required: ['ideas'],
  additionalProperties: false,
} as const;

export function createAnthropicIdeaMaker({ apiKey, model, fetch: f, timeoutMs = 60_000 }: AnthropicOptions): IdeaMaker {
  const client = new Anthropic({ apiKey, timeout: timeoutMs, ...(f ? { fetch: f } : {}) });
  return {
    async suggest({ system, user }) {
      const res = await client.messages.create({
        model,
        max_tokens: 4000,
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { format: { type: 'json_schema', schema: IDEAS_SCHEMA } },
      });
      if (res.stop_reason === 'refusal') throw new Error('the model declined to answer');
      const content = res.content.find((b) => b.type === 'text')?.text ?? '';
      try { return JSON.parse(content); } catch { return null; }
    },
  };
}

export type LlmProvider = 'openai' | 'anthropic';
/** Le fournisseur demandé, sinon deviné : une clé Anthropic commence par « sk-ant- ». */
export function providerOf(apiKey: string, asked?: string): LlmProvider {
  const a = asked?.trim().toLowerCase();
  if (a === 'anthropic' || a === 'claude') return 'anthropic';
  if (a) return 'openai';
  return apiKey.startsWith('sk-ant-') ? 'anthropic' : 'openai';
}

const NOTHING_SAVED: SavedIdeas = { ideas: [], occasion: null, budget: null, hint: null, at: null };

/** The last ideas suggested for this person, as they were shown. */
export function savedIdeas(db: DatabaseSync, personId: number, me: number = 0): SavedIdeas {
  const row = db.prepare('SELECT occasion, budget, hint, ideas, created_at AS at FROM suggestions WHERE account_id = ? AND person_id = ?').get(me, personId) as { occasion: Occasion | null; budget: number | null; hint: string | null; ideas: string; at: number } | undefined;
  if (!row) return NOTHING_SAVED;
  try {
    return { ...row, ideas: cleanIdeas(JSON.parse(row.ideas), []) };
  } catch {
    return NOTHING_SAVED;
  }
}

export function registerIdeas(app: Hono, ctx: Ctx): void {
  /** The person of the address, or the 404 to answer. */
  const personOf = (c: Context) => {
    const id = Number(c.req.param('personId'));
    return Number.isInteger(id) && ctx.db.prepare('SELECT 1 FROM people WHERE id = ?').get(id) ? id : null;
  };
  // What the AI suggested last time for this person: the page shows it again without asking the AI.
  app.get('/api/ideas/:personId', (c) => {
    const id = personOf(c);
    return id === null ? fail(c, 404, 'introuvable', MESSAGES[langOf(c)].personGone) : c.json(savedIdeas(ctx.db, id, viewerOf(c).id));
  });
  app.delete('/api/ideas/:personId', (c) => {
    const id = personOf(c);
    if (id === null) return fail(c, 404, 'introuvable', MESSAGES[langOf(c)].personGone);
    ctx.db.prepare('DELETE FROM suggestions WHERE account_id = ? AND person_id = ?').run(viewerOf(c).id, id);
    return c.json({ ok: true });
  });

  app.post('/api/ideas', async (c) => {
    const b = await body(c);
    const lang = langOf(c);
    const m = MESSAGES[lang];
    const me = viewerOf(c);
    // Only what this account sees goes to the AI.
    const state = readState(ctx, me);
    const person = state.people.find((p) => p.id === b.personId);
    if (!person) return fail(c, 404, 'introuvable', m.personGone);
    if (!person.giftTracking) return fail(c, 400, 'invalide', m.giftNoTracking(person.name));
    if (!ctx.ideas) return fail(c, 503, 'ia_absente', m.aiOff);
    const req: IdeaRequest = {
      personId: person.id,
      occasion: OCCASIONS.includes(b.occasion as Occasion) ? (b.occasion as Occasion) : undefined,
      budget: typeof b.budget === 'number' && b.budget > 0 && b.budget <= 100_000 ? Math.round(b.budget) : undefined,
      hint: text(b.hint, 300) ?? undefined,
    };
    let raw: unknown;
    try {
      raw = await ctx.ideas.suggest(buildPrompt(req, state, lang));
    } catch (e) {
      console.error('[giftrr] AI request failed:', e instanceof Error ? e.message : e);
      return fail(c, 502, 'ia_en_panne', m.aiDown);
    }
    const known = state.gifts.filter((g) => g.personIds.includes(person.id)).map((g) => g.title);
    const ideas = cleanIdeas(raw, known);
    // Kept for the next visit; an answer with nothing usable leaves the previous ideas in place.
    if (ideas.length > 0) {
      ctx.db.prepare('INSERT INTO suggestions (account_id, person_id, occasion, budget, hint, ideas, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, person_id) DO UPDATE SET occasion = excluded.occasion, budget = excluded.budget, hint = excluded.hint, ideas = excluded.ideas, created_at = excluded.created_at')
        .run(me.id, person.id, req.occasion ?? null, req.budget ?? null, req.hint ?? null, JSON.stringify(ideas), ctx.now());
    }
    return c.json({ ideas });
  });
}
