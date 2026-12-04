import { GiftLine } from '../components/GiftBits.tsx';
import { formatPrice, OCCASION_LABEL, plural } from '../labels.ts';
import { openGift, useApp } from '../state.ts';
import { giftDate, OCCASIONS, yearTotal, type Occasion } from '../types.ts';

const TITLES: Record<Occasion, string> = { birthday: 'Anniversaires', christmas: OCCASION_LABEL.christmas, treat: OCCASION_LABEL.treat };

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
      <div className="chips" role="group" aria-label="Année">
        {years.map((y) => <a key={y} className="chip" href={`#/annees/${y}`} aria-pressed={y === shown}>{y}</a>)}
      </div>
      <p className="year-total"><b>{formatPrice(total)}</b><span className="muted">{plural(bought.length, 'cadeau', 'cadeaux')} en {shown}</span></p>
      {bought.length === 0 && (
        <div className="empty">
          <p className="muted">Aucun cadeau acheté en {shown}.</p>
          <button type="button" className="btn" onClick={() => openGift({ status: 'bought', year: shown })}>Ajouter un cadeau</button>
        </div>
      )}
      {OCCASIONS.map((o) => {
        const list = bought.filter((g) => g.occasion === o).sort((a, b) => (giftDate(a, people) ?? '').localeCompare(giftDate(b, people) ?? '') || a.title.localeCompare(b.title, 'fr'));
        if (list.length === 0) return null;
        return (
          <section key={o} className="block">
            <div className="block-head"><h2>{TITLES[o]}</h2><span className="muted">{formatPrice(list.reduce((s, g) => s + (g.price ?? 0), 0))}</span></div>
            <ul className="lines">{list.map((g) => <GiftLine key={g.id} gift={g} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
