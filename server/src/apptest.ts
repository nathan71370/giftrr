import type { DatabaseSync } from 'node:sqlite';
import type { Hono } from 'hono';
import { createApp, type AppOptions } from './app.ts';
import { openDb } from './db.ts';

export const T0 = Date.parse('2026-12-04T10:00:00Z');
export const DAY = 86_400_000;

export type Res = { status: number; body: any; headers: Headers };
export type Rig = {
  app: Hono;
  db: DatabaseSync;
  advance(ms: number): void;
  get(path: string): Promise<Res>;
  post(path: string, body?: unknown, headers?: Record<string, string>): Promise<Res>;
  patch(path: string, body?: unknown): Promise<Res>;
  del(path: string): Promise<Res>;
};

/** Monte l'application sur une base en mémoire, avec une horloge pilotée par le test. */
export function rig(overrides: Partial<AppOptions> = {}): Rig {
  const db = openDb(':memory:');
  let clock = T0;
  const app = createApp({ db, now: () => clock, ...overrides });
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> => {
    // Les tests lisent les messages en français, sauf en-tête contraire.
    const base = { 'accept-language': 'fr', ...headers };
    const res = await app.request(path, {
      method,
      headers: body === undefined ? base : { 'content-type': 'application/json', ...base },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let parsed: any = text;
    try { parsed = JSON.parse(text); } catch { /* pas du JSON */ }
    return { status: res.status, body: parsed, headers: res.headers };
  };
  return {
    app,
    db,
    advance(ms) { clock += ms; },
    get: (p) => call('GET', p),
    post: (p, b, h) => call('POST', p, b ?? {}, h),
    patch: (p, b) => call('PATCH', p, b ?? {}),
    del: (p) => call('DELETE', p),
  };
}
