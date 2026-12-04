import { useEffect } from 'react';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { useRoute, type Route } from './nav.ts';
import { Ideas } from './screens/Ideas.tsx';
import { People, PersonPage } from './screens/People.tsx';
import { GiftSheet, PersonSheet, RatingPop } from './screens/Sheets.tsx';
import { Upcoming } from './screens/Upcoming.tsx';
import { Years } from './screens/Years.tsx';
import { appStore, closeAll, openGift, uiStore, useApp, useUi } from './state.ts';

const ICONS: Record<string, React.ReactNode> = {
  upcoming: <><rect x="3" y="4.5" width="15" height="12.5" rx="2.5" /><path d="M3 8.5h15M7 2.5v4M14 2.5v4" /></>,
  years: <><path d="M10.5 3 3 6.5l7.5 3.5L18 6.5Z" /><path d="m3 10.5 7.5 3.5 7.5-3.5M3 14.5 10.5 18l7.5-3.5" /></>,
  people: <><circle cx="7" cy="7" r="3" /><path d="M1.5 17a5.5 5.5 0 0 1 11 0M13 4.5a3 3 0 0 1 0 5.5M14.5 12.5a5 5 0 0 1 4 4.5" /></>,
  ideas: <><path d="M10.5 2.5a5.5 5.5 0 0 0-3 10.1V14h6v-1.4a5.5 5.5 0 0 0-3-10.1Z" /><path d="M8.5 17.5h4" /></>,
  add: <path d="M10.5 4v12M4.5 10h12" />,
};
const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 21 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

type Tab = { key: string; label: string; href: string; routes: Route['name'][] };
const TABS: Tab[] = [
  { key: 'upcoming', label: 'À venir', href: '#/', routes: ['upcoming'] },
  { key: 'years', label: 'Années', href: '#/annees', routes: ['years'] },
  { key: 'people', label: 'Personnes', href: '#/personnes', routes: ['people', 'person'] },
  { key: 'ideas', label: 'Idées', href: '#/idees', routes: ['ideas'] },
];
const TITLES: Record<Route['name'], string> = { upcoming: 'À venir', years: 'Année par année', people: 'Personnes', person: 'Personnes', ideas: 'Des idées de cadeaux' };

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'years': return <Years year={route.year} />;
    case 'people': return <People />;
    case 'person': return <PersonPage id={route.id} />;
    case 'ideas': return <Ideas personId={route.personId} />;
    default: return <Upcoming />;
  }
}

export function App() {
  const route = useRoute();
  const loaded = useApp((s) => s.loaded);
  const today = useApp((s) => s.today);
  const error = useApp((s) => s.error);
  const gift = useUi((s) => s.gift);
  const person = useUi((s) => s.person);
  const rating = useUi((s) => s.rating);

  useEffect(() => {
    void appStore.getState().load();
    // L'appli installée reste ouverte des jours : au retour, on relit la date du jour et les cadeaux,
    // sauf si un formulaire est ouvert (on ne change pas les données sous une saisie en cours).
    const refresh = () => {
      const ui = uiStore.getState();
      if (document.visibilityState === 'visible' && !ui.gift && ui.person === null) void appStore.getState().load();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => appStore.getState().clearError(), 6000);
    return () => clearTimeout(t);
  }, [error]);
  // Changer d'écran referme ce qui est ouvert par-dessus.
  useEffect(() => { closeAll(); }, [route]);

  if (!loaded) return <div className="empty full" aria-busy="true"><p className="muted">Chargement de tes cadeaux</p></div>;
  if (!today) return <div className="empty full"><p>Giftrr ne répond pas.</p><button type="button" className="btn" onClick={() => location.reload()}>Réessayer</button></div>;

  const addFor = route.name === 'person' ? { personIds: [route.id] } : {};
  return (
    <div className="shell">
      <nav className="nav" aria-label="Navigation principale">
        <a className="wordmark" href="#/">Giftrr</a>
        <ul>
          {TABS.map((t) => (
            <li key={t.key}><a href={t.href} aria-current={t.routes.includes(route.name) ? 'page' : undefined}><Icon name={t.key} /><span>{t.label}</span></a></li>
          ))}
          <li className="nav-add"><button type="button" onClick={() => openGift({ status: 'bought', ...addFor })}><Icon name="add" /><span className="wide">Ajouter un cadeau</span><span className="narrow" aria-hidden="true">Ajouter</span></button></li>
        </ul>
      </nav>
      <main className="main">
        <header className="top">
          <h1>{TITLES[route.name]}</h1>
          {route.name === 'person' && <a className="pill" href="#/personnes">Tout le monde</a>}
          <ThemeToggle />
        </header>
        <Screen route={route} />
      </main>
      {gift && <GiftSheet key={gift.gift?.id ?? 'new'} seed={gift} />}
      {person !== null && <PersonSheet key={person} id={person} />}
      {rating !== null && <RatingPop id={rating} />}
      {error && <div className="toast" role="alert">{error}</div>}
    </div>
  );
}
