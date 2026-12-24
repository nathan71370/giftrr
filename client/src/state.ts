import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { api } from './api.ts';
import { createAppStore, type AppState } from './store.ts';
import type { Gift, Occasion, Received, YearlyOccasion } from './types.ts';

export const appStore = createAppStore(api);
export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(appStore, pick);

/** Ce avec quoi s'ouvre le formulaire d'un cadeau : un cadeau existant, ou des valeurs de départ. */
export type GiftSeed = { gift?: Gift; personIds?: number[]; status?: 'idea' | 'bought'; occasion?: Occasion | null; year?: number | null; date?: string | null; /** an occasion of one's own */ customId?: number | null; /** a name and a product link to start from (shared from the phone) */ title?: string; link?: string };

/** The budgets being set: one occasion, and the people of its card. */
export type BudgetSeed = { occasion: YearlyOccasion; personIds: number[]; title: string };

/** What the form of a received gift opens with: an existing one, or who gave it. */
export type ReceivedSeed = { item?: Received; personIds?: number[] };

type Ui = {
  gift: GiftSeed | null;
  /** fiche d'une personne : son identifiant, ou 'new' */
  person: number | 'new' | null;
  /** cadeau en cours de notation */
  rating: number | null;
  /** budgets being set */
  budget: BudgetSeed | null;
  /** occasion of one's own being edited: its id, or 'new' */
  custom: number | 'new' | null;
  /** gift received being noted or edited */
  received: ReceivedSeed | null;
  /** personnes en mode masqué dont on a demandé à voir les cadeaux ici ; oublié au rechargement */
  revealed: number[];
};
export const uiStore = createStore<Ui>(() => ({ gift: null, person: null, rating: null, budget: null, custom: null, received: null, revealed: [] }));
export const useUi = <T,>(pick: (s: Ui) => T): T => useStore(uiStore, pick);
export const openGift = (seed: GiftSeed) => uiStore.setState({ gift: seed });
export const openPerson = (id: number | 'new') => uiStore.setState({ person: id });
export const openRating = (id: number) => uiStore.setState({ rating: id });
export const openBudget = (seed: BudgetSeed) => uiStore.setState({ budget: seed });
export const reveal = (id: number, shown: boolean) => uiStore.setState((s) => ({ revealed: shown ? [...new Set([...s.revealed, id])] : s.revealed.filter((x) => x !== id) }));
export const openCustom = (id: number | 'new') => uiStore.setState({ custom: id });
export const openReceived = (seed: ReceivedSeed) => uiStore.setState({ received: seed });
export const closeAll = () => uiStore.setState({ gift: null, person: null, rating: null, budget: null, custom: null, received: null });
