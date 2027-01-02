import { useEffect } from 'react';
import { createTheme } from '@azrodorza/inkrr';
import { HomeLink, LangToggle, ThemeToggle } from '@azrodorza/inkrr/react';
import { CurrencyToggle } from './components/CurrencyToggle.tsx';
import { lang, langStore, t } from './i18n.ts';
import { useRoute, type Route } from './nav.ts';
import { Birthdays } from './screens/Birthdays.tsx';
import { Ideas } from './screens/Ideas.tsx';
import { People, PersonPage } from './screens/People.tsx';
import { BudgetPop, CustomSheet, GiftSheet, PersonSheet, RatingPop, ReceivedSheet } from './screens/Sheets.tsx';
import { Upcoming } from './screens/Upcoming.tsx';
import { Years } from './screens/Years.tsx';
import { takeShared } from './share.ts';
import { appStore, closeAll, openGift, uiStore, useApp, useUi } from './state.ts';

const theme = createTheme('giftrr');
// A product page shared to the installed app: read before anything else changes the address.
let shared = takeShared();

const ICONS: Record<string, React.ReactNode> = {
  upcoming: <><rect x="3" y="4.5" width="15" height="12.5" rx="2.5" /><path d="M3 8.5h15M7 2.5v4M14 2.5v4" /></>,
  birthdays: <><path d="M3.5 17.5h14v-6a1.5 1.5 0 0 0-1.5-1.5H5a1.5 1.5 0 0 0-1.5 1.5Z" /><path d="M3.5 13.5c1.2 0 1.2 1 2.4 1s1.1-1 2.3-1 1.2 1 2.3 1 1.2-1 2.3-1 1.2 1 2.4 1 1.1-1 2.3-1M7 10V7.5M10.5 10V7.5M14 10V7.5M7 4.6v.2M10.5 4.6v.2M14 4.6v.2" /></>,
  years: <><path d="M10.5 3 3 6.5l7.5 3.5L18 6.5Z" /><path d="m3 10.5 7.5 3.5 7.5-3.5M3 14.5 10.5 18l7.5-3.5" /></>,
  people: <><circle cx="7" cy="7" r="3" /><path d="M1.5 17a5.5 5.5 0 0 1 11 0M13 4.5a3 3 0 0 1 0 5.5M14.5 12.5a5 5 0 0 1 4 4.5" /></>,
  ideas: <><path d="M10.5 2.5a5.5 5.5 0 0 0-3 10.1V14h6v-1.4a5.5 5.5 0 0 0-3-10.1Z" /><path d="M8.5 17.5h4" /></>,
  add: <path d="M10.5 4v12M4.5 10h12" />,
};
const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 21 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

type Tab = { key: 'upcoming' | 'birthdays' | 'years' | 'people' | 'ideas'; href: string; routes: Route['name'][] };
const TABS: Tab[] = [
  { key: 'upcoming', href: '#/', routes: ['upcoming'] },
  { key: 'birthdays', href: '#/anniversaires', routes: ['birthdays'] },
  { key: 'years', href: '#/annees', routes: ['years'] },
  { key: 'people', href: '#/personnes', routes: ['people', 'person'] },
  { key: 'ideas', href: '#/idees', routes: ['ideas'] },
];

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'birthdays': return <Birthdays />;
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
  const budget = useUi((s) => s.budget);
  const custom = useUi((s) => s.custom);
  const homeHref = useApp((s) => s.homeHref);
  const received = useUi((s) => s.received);

  useEffect(() => {
    void appStore.getState().load();
    // L'appli installée reste ouverte des jours : au retour, on relit la date du jour et les cadeaux,
    // sauf si un formulaire est ouvert (on ne change pas les données sous une saisie en cours).
    const refresh = () => {
      const ui = uiStore.getState();
      if (document.visibilityState === 'visible' && !ui.gift && ui.person === null && !ui.budget && ui.custom === null && !ui.received) void appStore.getState().load();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => appStore.getState().clearError(), 6000);
    return () => clearTimeout(t);
  }, [error]);
  // Something was shared to the app: the idea form opens with the name and the link, only the person is left to pick.
  useEffect(() => {
    if (!loaded || !today || !shared) return;
    openGift({ status: 'idea', title: shared.title, link: shared.link });
    shared = null;
  }, [loaded, today]);
  // Changer d'écran referme ce qui est ouvert par-dessus.
  useEffect(() => { closeAll(); }, [route]);

  if (!loaded) return <div className="empty full" aria-busy="true"><p className="muted">{t.loading}</p></div>;
  if (!today) return <div className="empty full"><p>{t.down}</p><button type="button" className="btn" onClick={() => location.reload()}>{t.retry}</button></div>;

  const addFor = route.name === 'person' ? { personIds: [route.id] } : {};
  return (
    <div className="shell">
      <nav className="nav" aria-label={t.nav.label}>
        <a className="wordmark" href="#/">Giftrr</a>
        <ul>
          {TABS.map((tab) => (
            <li key={tab.key}><a href={tab.href} aria-current={tab.routes.includes(route.name) ? 'page' : undefined}><Icon name={tab.key} />{tab.key === 'birthdays' ? <><span className="wide">{t.nav.birthdays}</span><span className="narrow" aria-hidden="true">{t.nav.birthdaysShort}</span></> : <span>{t.nav[tab.key]}</span>}</a></li>
          ))}
          <li className="nav-add"><button type="button" onClick={() => openGift({ status: 'bought', ...addFor })}><Icon name="add" /><span className="wide">{t.nav.add}</span><span className="narrow" aria-hidden="true">{t.nav.addShort}</span></button></li>
        </ul>
      </nav>
      <main className="main">
        <header className="top">
          <h1>{t.titles[route.name]}</h1>
          {route.name === 'person' && <a className="pill" href="#/personnes">{t.everyone}</a>}
          <div className="top-tools">{homeHref && <HomeLink href={homeHref} lang={lang} />}<CurrencyToggle /><LangToggle lang={langStore} /><ThemeToggle theme={theme} lang={lang} /></div>
        </header>
        <Screen route={route} />
      </main>
      {gift && <GiftSheet key={gift.gift?.id ?? 'new'} seed={gift} />}
      {person !== null && <PersonSheet key={person} id={person} />}
      {rating !== null && <RatingPop id={rating} />}
      {budget && <BudgetPop seed={budget} />}
      {custom !== null && <CustomSheet key={custom} id={custom} />}
      {received && <ReceivedSheet key={received.item?.id ?? 'new'} seed={received} />}
      {error && <div className="toast" role="alert">{error}</div>}
    </div>
  );
}
