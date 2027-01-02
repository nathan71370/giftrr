import { expect, test, vi } from 'vitest';
import { ApiError, type Api } from './api.ts';
import { setLang } from './i18n.ts';
import { formatPrice } from './labels.ts';
import { createAppStore } from './store.ts';
import type { Gift } from './types.ts';

setLang('fr');

const gift: Gift = { id: 1, personIds: [1], title: 'Sac', status: 'bought', occasion: 'christmas', year: 2025, date: null, price: 120, place: null, link: null, note: null, rating: null, customId: null, ownerId: 0, withIds: [], createdAt: 0 };
const fakeApi = (over: Partial<Api>): Api => ({
  state: async () => ({ people: [{ id: 1, name: 'Camille', birthDay: null, birthMonth: null, birthYear: null, relation: null, tastes: null, hidden: false, giftTracking: true }], gifts: [gift], budgets: [], customs: [], received: [], today: '2026-12-04', ai: false, currency: 'EUR', me: null, homeHref: null, accounts: [] }),
  addPerson: vi.fn(), patchPerson: vi.fn(), deletePerson: vi.fn(), addGift: vi.fn(), patchGift: vi.fn(), deleteGift: vi.fn(), setCurrency: vi.fn(), setBudgets: vi.fn(), addCustom: vi.fn(), patchCustom: vi.fn(), deleteCustom: vi.fn(), addReceived: vi.fn(), patchReceived: vi.fn(), deleteReceived: vi.fn(), setMe: vi.fn(), ideas: vi.fn(), savedIdeas: vi.fn(), clearIdeas: vi.fn(),
  ...over,
} as Api);

test('rate : la note s’affiche tout de suite, puis celle du serveur', async () => {
  let release!: (g: Gift) => void;
  const store = createAppStore(fakeApi({ patchGift: () => new Promise<Gift>((r) => { release = r; }) }));
  await store.getState().load();
  const pending = store.getState().rate(1, 8);
  expect(store.getState().gifts[0].rating).toBe(8);
  release({ ...gift, rating: 8 });
  await pending;
  expect(store.getState().gifts[0].rating).toBe(8);
  expect(store.getState().error).toBeNull();
});

test('rate : retour en arrière et message si l’enregistrement échoue', async () => {
  const store = createAppStore(fakeApi({ patchGift: async () => { throw new ApiError(400, 'Tu pourras noter ce cadeau une fois offert.'); } }));
  await store.getState().load();
  await store.getState().rate(1, 8);
  expect(store.getState().gifts[0].rating).toBeNull();
  expect(store.getState().error).toBe('Tu pourras noter ce cadeau une fois offert.');
});

test('removeGift : le cadeau revient si la suppression échoue', async () => {
  const store = createAppStore(fakeApi({ deleteGift: async () => { throw new ApiError(0, 'réseau'); } }));
  await store.getState().load();
  await store.getState().removeGift(1);
  expect(store.getState().gifts).toHaveLength(1);
  expect(store.getState().error).toMatch(/supprimé/);
});

test('saveGift : ajoute ou remplace, et laisse passer l’erreur au formulaire', async () => {
  const store = createAppStore(fakeApi({ addGift: async () => ({ ...gift, id: 2, title: 'Livre' }), patchGift: async () => { throw new ApiError(400, 'Donne un nom à ce cadeau.'); } }));
  await store.getState().load();
  await store.getState().saveGift({ title: 'Livre', personIds: [1] });
  expect(store.getState().gifts.map((g) => g.title)).toEqual(['Sac', 'Livre']);
  await expect(store.getState().saveGift({ title: '' }, 1)).rejects.toThrow('Donne un nom');
});

test('load en échec : message, et l’appli ne reste pas bloquée sur le chargement', async () => {
  const store = createAppStore(fakeApi({ state: async () => { throw new ApiError(0, 'x'); } }));
  await store.getState().load();
  expect(store.getState().loaded).toBe(true);
  expect(store.getState().error).toMatch(/charger/);
});

test('saveCurrency : la devise du serveur s’applique aux prix affichés', async () => {
  let currency = 'EUR';
  const base = fakeApi({});
  const store = createAppStore({ ...base, state: async () => ({ ...(await base.state()), currency }), setCurrency: async (c: string) => { currency = c; return { currency: c }; } } as Api);
  await store.getState().load();
  expect(formatPrice(45).replace(/\s/g, ' ')).toBe('45 €');
  await store.getState().saveCurrency('USD');
  expect(store.getState().currency).toBe('USD');
  expect(formatPrice(45).replace(/\s/g, ' ')).toBe('45 $');
  await store.getState().saveCurrency('EUR');
});

test('one never prepares a gift for oneself: the person one is leaves the gift tracking', async () => {
  const base = await fakeApi({}).state();
  const marc = { ...base.people[0], id: 2, name: 'Marc' };
  const signedIn = { ...base, people: [...base.people, marc], me: { id: 7, name: 'Camille', admin: false, personId: 1, accountHref: null } };
  const store = createAppStore(fakeApi({ state: async () => signedIn, setMe: async () => ({ ...signedIn, me: { ...signedIn.me, personId: null } }) }));
  await store.getState().load();
  expect(store.getState().people.map((p) => p.name)).toEqual(['Marc']);
  expect(store.getState().everyone).toHaveLength(2);
  await store.getState().saveMe(null);
  expect(store.getState().people.map((p) => p.name)).toEqual(['Camille', 'Marc']);
});
