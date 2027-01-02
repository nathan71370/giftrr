import { serve } from '@hono/node-server';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOidcAuth, readConfig } from 'oidc-app-auth';
import { oidcAuth, userOf } from 'oidc-app-auth/hono';
import type { SignIn } from './accounts.ts';
import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { createAnthropicIdeaMaker, createLlmIdeaMaker, providerOf } from './ideas.ts';
import { DEFAULT_TIME_ZONE, todayIn } from './occasions.ts';
import { DEFAULT_CURRENCY, validCurrency } from './types.ts';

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
  console.error(`Unknown time zone: "${timeZone}". Use an IANA name, for example Europe/Paris or America/Montreal.`);
  process.exit(1);
}

// La devise de départ ; elle se change ensuite dans l'appli.
const currency = (env('GIFTRR_CURRENCY') ?? DEFAULT_CURRENCY).toUpperCase();
if (!validCurrency(currency)) {
  console.error(`Unknown currency: "${currency}". Use an ISO 4217 code, for example EUR, USD or GBP.`);
  process.exit(1);
}

// The home button of the header leaves for this address (a start page listing the apps); none without it.
const homeHref = env('HOME_URL');
if (homeHref && !/^https?:\/\//.test(homeHref)) {
  console.error(`HOME_URL is not an http(s) address: "${homeHref}". Use a full address, for example https://start.example.com.`);
  process.exit(1);
}

const db = openDb(join(dataDir, 'giftrr.db'));
const llmKey = env('LLM_API_KEY');
const llmProvider = llmKey ? providerOf(llmKey, env('LLM_PROVIDER')) : undefined;
const ideas = !llmKey
  ? undefined
  : llmProvider === 'anthropic'
    ? createAnthropicIdeaMaker({ apiKey: llmKey, model: env('LLM_MODEL') ?? 'claude-opus-5-6' })
    : createLlmIdeaMaker({ baseUrl: env('LLM_BASE_URL') ?? 'https://api.groq.com/openai/v1', apiKey: llmKey, model: env('LLM_MODEL') ?? 'openai/gpt-oss-20b' });
const mcpToken = env('MCP_TOKEN');
// Sign-in through an OpenID Connect provider, when OIDC_ISSUER is set: one account per person (see accounts.ts).
// readConfig throws, naming what is missing, when it is half configured.
// The "groups" scope is asked for by default: it is what tells who is an admin. A variable left empty counts as unset.
const oidcEnv = { OIDC_SCOPES: 'openid profile email groups', ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v?.trim())) };
const oidc = env('OIDC_ISSUER') ? createOidcAuth({ config: readConfig(oidcEnv), appName: 'Giftrr' }) : null;
const signIn: SignIn | undefined = oidc
  ? {
      middleware: (isPublic) => oidcAuth(oidc, { public: isPublic }),
      identify: (c) => {
        const u = userOf(c);
        return u ? { sub: u.sub, name: u.name, isAdmin: u.isAdmin } : undefined;
      },
      accountHref: oidc.accountPath('/'),
    }
  : undefined;
const birthdaysPublic = /^(1|true|yes)$/i.test(env('BIRTHDAYS_PUBLIC') ?? '');
const app = createApp({ db, staticDir, ideas, timeZone, currency, mcpToken, signIn, birthdaysPublic, homeHref });

serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Giftrr listening on http://0.0.0.0:${info.port} (static: ${staticDir}, data: ${dataDir}, sign-in: ${oidc ? 'OIDC' : 'off'}, AI: ${ideas ? llmProvider : 'off'}, MCP: ${mcpToken ? 'on' : 'off'}, time zone: ${timeZone}, currency: ${currency})`);
});
