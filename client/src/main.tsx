import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './index.css';
import { App } from './App.tsx';
import { useLang } from './i18n.ts';

/** Changer de langue remonte toute l'application : chaque texte est relu dans la nouvelle langue. */
function Root() {
  const lang = useLang();
  return <App key={lang} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);

// Le service worker ne tourne qu'en production : en dev il gênerait le rechargement à chaud.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
