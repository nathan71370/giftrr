import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Api, GiftInput, PersonInput } from './api.ts';
import { lang, t } from './i18n.ts';
import { setCurrency } from './labels.ts';
import type { Gift, Person } from './types.ts';

export type AppState = {
  people: Person[];
  gifts: Gift[];
  today: string;
  ai: boolean;
  /** devise des prix, partagée par tous les appareils */
  currency: string;
  loaded: boolean;
  /** message à montrer, déjà rédigé */
  error: string | null;
  load(): Promise<void>;
  /** Crée ou modifie. Lève l'erreur du serveur : le formulaire l'affiche à côté de la saisie. */
  savePerson(input: PersonInput, id?: number): Promise<Person>;
  saveGift(input: GiftInput, id?: number): Promise<Gift>;
  /** Note un cadeau : l'écran change tout de suite, et revient en arrière si l'enregistrement échoue. */
  rate(id: number, rating: number | null): Promise<void>;
  removeGift(id: number): Promise<void>;
  removePerson(id: number): Promise<void>;
  /** Change la devise pour tout le monde. Ne convertit aucun prix. */
  saveCurrency(code: string): Promise<void>;
  clearError(): void;
};

const byName = (a: Person, b: Person) => a.name.localeCompare(b.name, lang);

export function createAppStore(api: Api): StoreApi<AppState> {
  return createStore<AppState>((set, get) => {
    const putGift = (g: Gift) => set({ gifts: get().gifts.some((x) => x.id === g.id) ? get().gifts.map((x) => (x.id === g.id ? g : x)) : [...get().gifts, g] });
    return {
      people: [], gifts: [], today: '', ai: false, currency: 'EUR', loaded: false, error: null,
      async load() {
        try {
          const state = await api.state();
          // Avant d'afficher : les prix se rédigent dans cette devise.
          setCurrency(state.currency);
          set({ ...state, loaded: true });
        } catch {
          set({ loaded: true, error: t.errors.load });
        }
      },
      async savePerson(input, id) {
        const p = id === undefined ? await api.addPerson(input) : await api.patchPerson(id, input);
        set({ people: [...get().people.filter((x) => x.id !== p.id), p].sort(byName) });
        return p;
      },
      async saveGift(input, id) {
        const g = id === undefined ? await api.addGift(input) : await api.patchGift(id, input);
        putGift(g);
        return g;
      },
      async rate(id, rating) {
        const before = get().gifts.find((g) => g.id === id);
        if (!before) return;
        putGift({ ...before, rating });
        try {
          putGift(await api.patchGift(id, { rating }));
        } catch (e) {
          putGift(before);
          set({ error: e instanceof Error && e.message ? e.message : t.errors.rate });
        }
      },
      async removeGift(id) {
        const before = get().gifts;
        set({ gifts: before.filter((g) => g.id !== id) });
        try {
          await api.deleteGift(id);
        } catch {
          set({ gifts: before, error: t.errors.removeGift });
        }
      },
      async removePerson(id) {
        try {
          await api.deletePerson(id);
          // Le serveur a aussi retiré les cadeaux qui n'avaient plus personne : on relit tout.
          await get().load();
        } catch {
          set({ error: t.errors.removePerson });
        }
      },
      async saveCurrency(code) {
        try {
          await api.setCurrency(code);
          // On relit tout : chaque écran réécrit ses prix dans la nouvelle devise.
          await get().load();
        } catch (e) {
          set({ error: e instanceof Error && e.message ? e.message : t.errors.currency });
        }
      },
      clearError: () => set({ error: null }),
    };
  });
}
