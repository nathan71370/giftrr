// L'IA à idées : un petit LLM « compatible OpenAI » (Groq par défaut), jamais l'API Anthropic.
// Le serveur compose la demande à partir de l'historique, puis ne garde de la réponse que ce qui est exploitable.
import type { Hono } from 'hono';
import { body, fail, readState, text, type Ctx } from './app.ts';
import { ageAt, fold, giftDate, isGiven, listNames } from './occasions.ts';
import { OCCASIONS, type Idea, type IdeaRequest, type Occasion, type State } from './types.ts';

export interface IdeaMaker {
  /** Renvoie la réponse du modèle, déjà décodée du JSON si possible. Lève en cas de panne. */
  suggest(prompt: { system: string; user: string }): Promise<unknown>;
}

const OCCASION_FR: Record<Occasion, string> = { birthday: 'son anniversaire', christmas: 'Noël', treat: 'le plaisir d’offrir, sans occasion particulière' };
export const MAX_IDEAS = 6;

export function buildPrompt(req: IdeaRequest, { people, gifts, today }: Pick<State, 'people' | 'gifts' | 'today'>): { system: string; user: string } {
  const p = people.find((x) => x.id === req.personId)!;
  const mine = gifts.filter((g) => g.personIds.includes(p.id));
  const others = (ids: number[]) => listNames(people.filter((x) => x.id !== p.id && ids.includes(x.id)).map((x) => x.name));
  const line = (g: (typeof mine)[number]) => {
    const bits = [g.title];
    if (g.year) bits.push(String(g.year));
    if (g.personIds.length > 1) bits.push(`commun avec ${others(g.personIds)}`);
    if (g.rating !== null) bits.push(`noté ${g.rating}/10`);
    return `- ${bits.join(', ')}`;
  };
  const given = mine.filter((g) => isGiven(g, people, today)).sort((a, b) => (giftDate(b, people) ?? '').localeCompare(giftDate(a, people) ?? ''));
  const waiting = mine.filter((g) => !isGiven(g, people, today));
  const age = ageAt(p, Number(today.slice(0, 4)));
  const user = [
    `Personne : ${p.name}${age !== null ? `, ${age} ans dans l'année` : ''}${p.relation ? ` (${p.relation})` : ''}.`,
    p.tastes ? `Ce que je sais de ses goûts : ${p.tastes}` : 'Je n’ai rien noté sur ses goûts.',
    given.length ? `Cadeaux déjà offerts (une note haute = ça a plu, une note basse = à éviter) :\n${given.map(line).join('\n')}` : 'Aucun cadeau offert pour l’instant.',
    waiting.length ? `Déjà prévu ou en idée, à ne pas reproposer :\n${waiting.map(line).join('\n')}` : '',
    `Occasion : ${req.occasion ? OCCASION_FR[req.occasion] : 'non précisée'}.`,
    req.budget ? `Budget : ${req.budget} € au maximum par idée.` : 'Pas de budget fixé : reste raisonnable.',
    req.hint ? `Ma demande : ${req.hint}` : '',
  ].filter(Boolean).join('\n\n');
  const system = `Tu aides quelqu'un à trouver des idées de cadeaux pour un proche. Nous sommes le ${today}.
Réponds uniquement par un objet JSON, sans texte autour : {"ideas":[{"title":"…","why":"…","price":0}]}
- 8 idées concrètes, variées, qu'on peut acheter en France (un objet ou une expérience précise, pas une catégorie vague).
- "title" : le cadeau, en moins de 60 caractères. "why" : une phrase qui relie l'idée à ce que tu sais de la personne. "price" : prix estimé en euros, nombre entier.
- Appuie-toi sur ses goûts et sur les cadeaux bien notés ; évite ce qui ressemble aux cadeaux mal notés.
- Ne repropose aucun cadeau déjà offert, prévu ou en idée. N'invente rien sur la personne.
- Respecte le budget s'il est donné. Écris en français, en tutoyant.`;
  return { system, user };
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
      if (!res.ok) throw new Error(`le LLM a répondu ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content ?? '';
      try { return JSON.parse(content); } catch { return null; }
    },
  };
}

export function registerIdeas(app: Hono, ctx: Ctx): void {
  app.post('/api/ideas', async (c) => {
    const b = await body(c);
    const state = readState(ctx);
    const person = state.people.find((p) => p.id === b.personId);
    if (!person) return fail(c, 404, 'introuvable', 'Cette personne n’existe plus.');
    if (!ctx.ideas) return fail(c, 503, 'ia_absente', 'L’IA n’est pas configurée : il manque la clé.');
    const req: IdeaRequest = {
      personId: person.id,
      occasion: OCCASIONS.includes(b.occasion as Occasion) ? (b.occasion as Occasion) : undefined,
      budget: typeof b.budget === 'number' && b.budget > 0 && b.budget <= 100_000 ? Math.round(b.budget) : undefined,
      hint: text(b.hint, 300) ?? undefined,
    };
    let raw: unknown;
    try {
      raw = await ctx.ideas.suggest(buildPrompt(req, state));
    } catch (e) {
      console.error('[giftrr] IA en panne :', e instanceof Error ? e.message : e);
      return fail(c, 502, 'ia_en_panne', 'L’IA ne répond pas, réessaie plus tard.');
    }
    const known = state.gifts.filter((g) => g.personIds.includes(person.id)).map((g) => g.title);
    return c.json({ ideas: cleanIdeas(raw, known) });
  });
}
