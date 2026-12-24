import { lang, t } from './i18n.ts';
import type { Budget, CustomOccasion, Gift, Idea, IdeaRequest, Person, Received, SavedIdeas, State } from './types.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      // Le serveur rédige ses messages d'erreur dans la langue de l'interface.
      headers: { 'accept-language': lang, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, t.errors.offline);
  }
  const data = await res.json().catch(() => null);
  // The session is over (or never started): off to sign in, then back to the app.
  if (res.status === 401 && data?.error === 'signed_out' && typeof location !== 'undefined') {
    location.assign(typeof data.loginUrl === 'string' && data.loginUrl.startsWith('/') ? data.loginUrl : '/auth/login');
    return new Promise<T>(() => {});
  }
  if (!res.ok) throw new ApiError(res.status, data?.message ?? t.errors.http(res.status));
  return data as T;
}

export type PersonInput = Partial<Omit<Person, 'id'>>;
/** A budget to set, or to remove with an amount of `null`. */
export type BudgetInput = Omit<Budget, 'amount'> & { amount: number | null };
export type GiftInput = Partial<Omit<Gift, 'id' | 'createdAt'>>;
export type CustomInput = Omit<CustomOccasion, 'id'>;
export type ReceivedInput = Omit<Received, 'id' | 'createdAt'>;

export const api = {
  state: () => call<State>('GET', '/api/state'),
  addPerson: (p: PersonInput) => call<Person>('POST', '/api/people', p),
  patchPerson: (id: number, p: PersonInput) => call<Person>('PATCH', `/api/people/${id}`, p),
  deletePerson: (id: number) => call<{ ok: true }>('DELETE', `/api/people/${id}`),
  addGift: (g: GiftInput) => call<Gift>('POST', '/api/gifts', g),
  patchGift: (id: number, g: GiftInput) => call<Gift>('PATCH', `/api/gifts/${id}`, g),
  deleteGift: (id: number) => call<{ ok: true }>('DELETE', `/api/gifts/${id}`),
  setBudgets: (budgets: BudgetInput[]) => call<{ budgets: Budget[] }>('POST', '/api/budgets', { budgets }),
  addCustom: (o: CustomInput) => call<CustomOccasion>('POST', '/api/occasions', o),
  patchCustom: (id: number, o: CustomInput) => call<CustomOccasion>('PATCH', `/api/occasions/${id}`, o),
  deleteCustom: (id: number) => call<{ ok: true }>('DELETE', `/api/occasions/${id}`),
  addReceived: (r: ReceivedInput) => call<Received>('POST', '/api/received', r),
  patchReceived: (id: number, r: ReceivedInput) => call<Received>('PATCH', `/api/received/${id}`, r),
  deleteReceived: (id: number) => call<{ ok: true }>('DELETE', `/api/received/${id}`),
  setMe: (personId: number | null) => call<State>('PATCH', '/api/me', { personId }),
  setCurrency: (currency: string) => call<{ currency: string }>('PATCH', '/api/settings', { currency }),
  ideas: (req: IdeaRequest) => call<{ ideas: Idea[] }>('POST', '/api/ideas', req),
  savedIdeas: (personId: number) => call<SavedIdeas>('GET', `/api/ideas/${personId}`),
  clearIdeas: (personId: number) => call<{ ok: true }>('DELETE', `/api/ideas/${personId}`),
};
export type Api = typeof api;
