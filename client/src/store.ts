import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Api, BudgetInput, CustomInput, GiftInput, PersonInput, ReceivedInput } from './api.ts';
import { lang, t } from './i18n.ts';
import { setCurrency } from './labels.ts';
import { tracked, type Account, type Budget, type CustomOccasion, type Gift, type Me, type Person, type Received, type State } from './types.ts';

export type AppState = {
  /** le suivi des cadeaux : les personnes suivies, et leurs cadeaux. C'est ce que lisent les écrans de cadeaux. */
  people: Person[];
  gifts: Gift[];
  /** tout le monde, personnes « anniversaire seulement » comprises : pour Anniversaires et les fiches */
  everyone: Person[];
  /** tous les cadeaux, y compris ceux gardés de côté pour une personne passée en « anniversaire seulement » */
  allGifts: Gift[];
  /** what is planned per person for a birthday or for Christmas */
  budgets: Budget[];
  /** occasions of one's own, coming back every year */
  customs: CustomOccasion[];
  /** gifts one received, most recent year first */
  received: Received[];
  /** who is signed in; `null` when Giftrr runs without sign-in */
  me: Me | null;
  /** where the home button of the header leads; `null`: no button */
  homeHref: string | null;
  /** the other accounts, to make a gift with them */
  accounts: Account[];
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
  /** Sets or removes budgets. Throws the server's error: the form shows it. */
  saveBudgets(input: BudgetInput[]): Promise<void>;
  /** Creates or changes an occasion of one's own. Throws the server's error: the form shows it. */
  saveCustom(input: CustomInput, id?: number): Promise<void>;
  removeCustom(id: number): Promise<void>;
  /** Creates or changes a gift one received. Throws the server's error: the form shows it. */
  saveReceived(input: ReceivedInput, id?: number): Promise<void>;
  removeReceived(id: number): Promise<void>;
  /** Note un cadeau : l'écran change tout de suite, et revient en arrière si l'enregistrement échoue. */
  rate(id: number, rating: number | null): Promise<void>;
  removeGift(id: number): Promise<void>;
  removePerson(id: number): Promise<void>;
  /** Change la devise pour tout le monde. Ne convertit aucun prix. */
  saveCurrency(code: string): Promise<void>;
  /** Says which person of the list one is (or nobody): what one sees changes, so everything is read again. */
  saveMe(personId: number | null): Promise<void>;
  clearError(): void;
};

const byName = (a: Person, b: Person) => a.name.localeCompare(b.name, lang);
/** Range tout le monde et tous les cadeaux, et en tire ce que montre le suivi des cadeaux : jamais soi-même, on ne s'offre rien. */
const scopedFor = (everyone: Person[], allGifts: Gift[], self: number | null) => ({ everyone, allGifts, ...tracked({ people: everyone.filter((p) => p.id !== self), gifts: allGifts }) });

export function createAppStore(api: Api): StoreApi<AppState> {
  return createStore<AppState>((set, get) => {
    const scoped = (everyone: Person[], allGifts: Gift[]) => scopedFor(everyone, allGifts, get().me?.personId ?? null);
    const show = (state: State) => {
      // Avant d'afficher : les prix se rédigent dans cette devise.
      setCurrency(state.currency);
      set({ ...state, customs: state.customs ?? [], received: state.received ?? [], me: state.me ?? null, homeHref: state.homeHref ?? null, accounts: state.accounts ?? [], ...scopedFor(state.people, state.gifts, state.me?.personId ?? null), loaded: true });
    };
    const putGift = (g: Gift) => set(scoped(get().everyone, get().allGifts.some((x) => x.id === g.id) ? get().allGifts.map((x) => (x.id === g.id ? g : x)) : [...get().allGifts, g]));
    return {
      people: [], gifts: [], everyone: [], allGifts: [], budgets: [], customs: [], received: [], me: null, homeHref: null, accounts: [], today: '', ai: false, currency: 'EUR', loaded: false, error: null,
      async load() {
        try {
          show(await api.state());
        } catch {
          set({ loaded: true, error: t.errors.load });
        }
      },
      async savePerson(input, id) {
        const p = id === undefined ? await api.addPerson(input) : await api.patchPerson(id, input);
        set(scoped([...get().everyone.filter((x) => x.id !== p.id), p].sort(byName), get().allGifts));
        return p;
      },
      async saveGift(input, id) {
        const g = id === undefined ? await api.addGift(input) : await api.patchGift(id, input);
        putGift(g);
        return g;
      },
      async saveBudgets(input) {
        set({ budgets: (await api.setBudgets(input)).budgets });
      },
      async saveCustom(input, id) {
        if (id === undefined) await api.addCustom(input);
        else await api.patchCustom(id, input);
        // Gifts not given yet may have moved with the occasion: read everything again.
        await get().load();
      },
      async removeCustom(id) {
        try {
          await api.deleteCustom(id);
          await get().load();
        } catch {
          set({ error: t.errors.removeCustom });
        }
      },
      async saveReceived(input, id) {
        const r = id === undefined ? await api.addReceived(input) : await api.patchReceived(id, input);
        set({ received: [...get().received.filter((x) => x.id !== r.id), r].sort((a, b) => b.year - a.year || b.id - a.id) });
      },
      async removeReceived(id) {
        const before = get().received;
        set({ received: before.filter((x) => x.id !== id) });
        try {
          await api.deleteReceived(id);
        } catch {
          set({ received: before, error: t.errors.removeReceived });
        }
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
        const before = get().allGifts;
        set(scoped(get().everyone, before.filter((g) => g.id !== id)));
        try {
          await api.deleteGift(id);
        } catch {
          set({ ...scoped(get().everyone, before), error: t.errors.removeGift });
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
      async saveMe(personId) {
        try {
          show(await api.setMe(personId));
        } catch (e) {
          set({ error: e instanceof Error && e.message ? e.message : t.account.errors.me });
        }
      },
      clearError: () => set({ error: null }),
    };
  });
}
