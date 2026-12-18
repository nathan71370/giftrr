import { useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { GiftLine, useMask } from '../components/GiftBits.tsx';
import { t } from '../i18n.ts';
import { byText, formatPrice } from '../labels.ts';
import { openGift, useApp } from '../state.ts';
import { giftDate, OCCASIONS, sumPrices, type Occasion } from '../types.ts';

export function Years({ year }: { year?: number }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  // Les filtres tiennent d'une année à l'autre : on compare souvent la même personne sur plusieurs années.
  const [personId, setPersonId] = useState<number | null>(null);
  const [occasion, setOccasion] = useState<Occasion | ''>('');
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear, ...gifts.flatMap((g) => (g.status === 'bought' && g.year ? [g.year] : []))])].sort((a, b) => b - a);
  const shown = year && years.includes(year) ? year : thisYear;
  const person = people.find((p) => p.id === personId);
  const inYear = gifts.filter((g) => g.status === 'bought' && g.year === shown);
  const bought = inYear.filter((g) => (!person || g.personIds.includes(person.id)) && (!occasion || g.occasion === occasion));
  const filtered = !!person || occasion !== '';
  // Les montants des cadeaux masqués ne comptent dans aucun total affiché.
  const mask = useMask();
  const visible = (list: typeof bought) => list.filter((g) => !mask.gift(g));
  const someMasked = bought.some((g) => mask.gift(g));
  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t.years.label}>
        {years.map((y) => <a key={y} className="chip" href={`#/annees/${y}`} aria-pressed={y === shown}>{y}</a>)}
      </div>
      <div className="filters">
        <Select aria-label={t.years.person} value={person ? String(person.id) : ''} onChange={(v) => setPersonId(v ? Number(v) : null)} options={[{ value: '', label: t.everyone }, ...people.map((p) => ({ value: String(p.id), label: p.name }))]} />
        <Select aria-label={t.form.occasion} value={occasion} onChange={(v) => setOccasion(v as Occasion | '')} options={[{ value: '', label: t.years.allOccasions }, ...OCCASIONS.map((o) => ({ value: o, label: t.occasion[o] }))]} />
        {filtered && <button type="button" className="link" onClick={() => { setPersonId(null); setOccasion(''); }}>{t.years.clear}</button>}
      </div>
      <p className="year-total"><b>{formatPrice(sumPrices(visible(bought)))}</b><span className="muted">{t.years.giftsIn(bought.length, shown)}{someMasked ? ` · ${t.mask.excluded}` : ''}</span></p>
      {bought.length === 0 && (
        <div className="empty">
          <p className="muted">{inYear.length === 0 ? t.years.none(shown) : t.years.noMatch(shown)}</p>
          {inYear.length === 0 && <button type="button" className="btn" onClick={() => openGift({ status: 'bought', year: shown })}>{t.nav.add}</button>}
        </div>
      )}
      {OCCASIONS.map((o) => {
        const list = bought.filter((g) => g.occasion === o).sort((a, b) => (giftDate(a, people) ?? '').localeCompare(giftDate(b, people) ?? '') || byText(a.title, b.title));
        if (list.length === 0) return null;
        return (
          <section key={o} className="surface-block">
            <div className="block-head"><h2>{t.occasions[o]}</h2>{visible(list).length > 0 && <span className="muted">{formatPrice(sumPrices(visible(list)))}</span>}</div>
            <ul className="lines">{list.map((g) => <GiftLine key={g.id} gift={g} forPerson={person?.id} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
