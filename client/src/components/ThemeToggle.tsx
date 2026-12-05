import { lang, setLang, t } from '../i18n.ts';
import { CURRENCIES, currencyLabel, currencySymbol } from '../labels.ts';
import { appStore, useApp } from '../state.ts';

/** Bouton de devise : affiche le symbole en cours ; la liste s'ouvre au clic. Le choix vaut pour tous les appareils. */
export function CurrencyToggle() {
  const currency = useApp((s) => s.currency);
  // La devise du serveur peut ne pas être dans la liste proposée : on la montre quand même.
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];
  return (
    <label className="currency-toggle" title={t.currency}>
      <span aria-hidden="true">{currencySymbol()}</span>
      <select aria-label={t.currency} value={currency} onChange={(e) => void appStore.getState().saveCurrency(e.target.value)}>
        {currencies.map((c) => <option key={c} value={c}>{currencyLabel(c)}</option>)}
      </select>
    </label>
  );
}
import { switchTheme, useTheme } from '../theme.ts';

/** Bouton de langue : affiche la langue en cours, un clic passe à l'autre. */
export function LangToggle() {
  return (
    <button type="button" className="lang-toggle" lang={lang === 'fr' ? 'en' : 'fr'} aria-label={t.otherLang} title={t.otherLang} onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}>
      <span aria-hidden="true">{lang.toUpperCase()}</span>
    </button>
  );
}

/** Bouton soleil/lune : le soleil perd ses rayons et se fait croquer en lune. */
export function ThemeToggle() {
  const theme = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button" className="theme-toggle" data-theme-now={theme}
      aria-label={next === 'dark' ? t.toDark : t.toLight} title={next === 'dark' ? t.toDark : t.toLight}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        switchTheme(next, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <mask id="theme-bite">
          <rect width="24" height="24" fill="#fff" />
          <circle className="theme-bite" cx="24" cy="4" r="7" fill="#000" />
        </mask>
        <circle className="theme-disc" cx="12" cy="12" r="5" fill="currentColor" mask="url(#theme-bite)" />
        <g className="theme-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </g>
      </svg>
    </button>
  );
}
