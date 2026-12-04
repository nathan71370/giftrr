import { GiftLine } from '../components/GiftBits.tsx';
import { t } from '../i18n.ts';
import { byText, formatPrice } from '../labels.ts';
import { openGift, useApp } from '../state.ts';
import { giftDate, OCCASIONS, yearTotal } from '../types.ts';

export function Years({ year }: { year?: number }) {
  const people = useApp((s) => s.people);
  const gifts = useApp((s) => s.gifts);
  const today = useApp((s) => s.today);
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear, ...gifts.flatMap((g) => (g.status === 'bought' && g.year ? [g.year] : []))])].sort((a, b) => b - a);
  const shown = year && years.includes(year) ? year : thisYear;
  const bought = gifts.filter((g) => g.status === 'bought' && g.year === shown);
  const total = yearTotal(gifts, shown);
  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t.years.label}>
        {years.map((y) => <a key={y} className="chip" href={`#/annees/${y}`} aria-pressed={y === shown}>{y}</a>)}
      </div>
      <p className="year-total"><b>{formatPrice(total)}</b><span className="muted">{t.years.giftsIn(bought.length, shown)}</span></p>
      {bought.length === 0 && (
        <div className="empty">
          <p className="muted">{t.years.none(shown)}</p>
          <button type="button" className="btn" onClick={() => openGift({ status: 'bought', year: shown })}>{t.nav.add}</button>
        </div>
      )}
      {OCCASIONS.map((o) => {
        const list = bought.filter((g) => g.occasion === o).sort((a, b) => (giftDate(a, people) ?? '').localeCompare(giftDate(b, people) ?? '') || byText(a.title, b.title));
        if (list.length === 0) return null;
        return (
          <section key={o} className="block">
            <div className="block-head"><h2>{t.occasions[o]}</h2><span className="muted">{formatPrice(list.reduce((s, g) => s + (g.price ?? 0), 0))}</span></div>
            <ul className="lines">{list.map((g) => <GiftLine key={g.id} gift={g} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
