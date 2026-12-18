import { Select } from '@azrodorza/inkrr/react';
import { t } from '../i18n.ts';
import { CURRENCIES, currencyLabel, currencySymbol } from '../labels.ts';
import { appStore, useApp } from '../state.ts';

/** Currency button: shows the current symbol; the list opens on click. The choice applies to every device. */
export function CurrencyToggle() {
  const currency = useApp((s) => s.currency);
  // The server's currency may not be in the offered list: show it anyway.
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];
  return (
    <span className="currency-toggle" title={t.currency}>
      <span aria-hidden="true">{currencySymbol()}</span>
      {/* The list's own button lies over the symbol, unseen: the symbol is the closed field. */}
      <Select aria-label={t.currency} value={currency} onChange={(v) => void appStore.getState().saveCurrency(v)} options={currencies.map((c) => ({ value: c, label: currencyLabel(c) }))} />
    </span>
  );
}
