import { serve } from '@hono/node-server';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { createLlmIdeaMaker } from './ideas.ts';
import { DEFAULT_TIME_ZONE, todayIn } from './occasions.ts';

const env = (k: string) => process.env[k]?.trim() || undefined;
const port = Number(process.env.PORT ?? 3000);
const here = fileURLToPath(new URL('.', import.meta.url));
const dataDir = process.env.DATA_DIR ?? join(here, '..', '..', 'data');
const staticDir = process.env.STATIC_DIR ?? join(here, '..', '..', 'client', 'dist');

// Le fuseau décide de « aujourd'hui » : un cadeau devient « offert » à minuit, heure locale.
const timeZone = env('GIFTRR_TZ') ?? env('TZ') ?? DEFAULT_TIME_ZONE;
try {
  todayIn(Date.now(), timeZone);
} catch {
  console.error(`Fuseau horaire inconnu : « ${timeZone} ». Utilise un nom IANA, par exemple Europe/Paris ou America/Montreal.`);
  process.exit(1);
}

const db = openDb(join(dataDir, 'giftrr.db'));
const llmKey = env('LLM_API_KEY');
const ideas = llmKey
  ? createLlmIdeaMaker({ baseUrl: env('LLM_BASE_URL') ?? 'https://api.groq.com/openai/v1', apiKey: llmKey, model: env('LLM_MODEL') ?? 'openai/gpt-oss-20b' })
  : undefined;
const app = createApp({ db, staticDir, ideas, timeZone });

serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Giftrr écoute sur http://0.0.0.0:${info.port} (statique: ${staticDir}, data: ${dataDir}, IA: ${ideas ? 'oui' : 'non'}, fuseau: ${timeZone})`);
});
