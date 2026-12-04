import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { t } from '../i18n.ts';
import { formatPrice, parsePrice } from '../labels.ts';
import { go } from '../nav.ts';
import { appStore, useApp } from '../state.ts';
import { nextBirthday, nextOccasion, OCCASIONS, type Idea, type Occasion } from '../types.ts';

export function Ideas({ personId }: { personId?: number }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  const ai = useApp((s) => s.ai);
  const person = people.find((p) => p.id === personId) ?? people[0];
  const [occasion, setOccasion] = useState<Occasion | ''>('');
  const [budget, setBudget] = useState('');
  const [hint, setHint] = useState('');
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<string | null>(null);
  // La personne affichée, pour écarter une réponse arrivée après qu'on en a changé.
  const current = useRef(person?.id);
  current.current = person?.id;

  // Changer de personne efface les propositions de la précédente.
  useEffect(() => { setIdeas(null); setKept([]); setError(null); }, [person?.id]);

  if (!person) return <div className="empty"><p>{t.ideas.needPerson}</p><a className="btn" href="#/personnes">{t.ideas.seePeople}</a></div>;

  const noBirthday = occasion === 'birthday' && !nextBirthday(person, today);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = parsePrice(budget);
    if (b === undefined) { setError(t.errors.budget); return; }
    setBusy(true); setError(null); setIdeas(null); setKept([]);
    try {
      const res = await api.ideas({ personId: person.id, occasion: occasion || undefined, budget: b ?? undefined, hint: hint.trim() || undefined });
      if (current.current === person.id) setIdeas(res.ideas);
    } catch (err) {
      if (current.current === person.id) setError(err instanceof Error ? err.message : t.errors.ai);
    } finally {
      setBusy(false);
    }
  };
  const keep = async (idea: Idea) => {
    // Une idée pour un anniversaire ou Noël vise la prochaine fois ; un plaisir d'offrir n'a pas encore de date.
    let when: { occasion: Occasion; year: number } | Record<string, never> = {};
    if (occasion === 'christmas') when = { occasion, year: Number(today.slice(0, 4)) + (today.slice(5) > '12-25' ? 1 : 0) };
    if (occasion === 'birthday' && !noBirthday) when = { occasion, year: Number(nextBirthday(person, today)!.slice(0, 4)) };
    if (keeping) return;
    setKeeping(idea.title);
    try {
      await appStore.getState().saveGift({ title: idea.title, personIds: [person.id], status: 'idea', price: idea.price, note: idea.why || null, ...when });
      setKept((k) => [...k, idea.title]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.keep);
    } finally {
      setKeeping(null);
    }
  };
  const suggested = nextOccasion(person, today).occasion;

  return (
    <div className="page">
      {!ai && <p className="note">{t.ideas.aiOff[0]}<code>LLM_API_KEY</code>{t.ideas.aiOff[1]}</p>}
      <form className="ideas-form form" onSubmit={ask}>
        <div className="form-row3">
          <label className="select"><span>{t.ideas.who}</span>
            <select value={person.id} onChange={(e) => go(`#/idees/${e.target.value}`)}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </label>
          <label className="select"><span>{t.ideas.occasion}</span>
            <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion | '')}>
              <option value="">{t.ideas.any}</option>
              {OCCASIONS.map((o) => <option key={o} value={o}>{t.occasion[o]}{o === suggested ? t.ideas.next : ''}</option>)}
            </select>
          </label>
          <label><span>{t.ideas.budget}</span><input className="field" inputMode="decimal" placeholder={t.ideas.budgetExample} value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
        </div>
        <label><span>{t.ideas.wish}</span><input className="field" placeholder={t.ideas.wishExample} maxLength={300} value={hint} onChange={(e) => setHint(e.target.value)} /></label>
        {noBirthday && <p className="muted hint" style={{ margin: 0 }}>{t.ideas.noBirthday(person.name)}</p>}
        {!person.tastes && <p className="muted hint" style={{ margin: 0 }}>{t.ideas.tip(person.name)[0]}<a className="link" href={`#/personne/${person.id}`}>{t.ideas.tip(person.name)[1]}</a>{t.ideas.tip(person.name)[2]}</p>}
        <div><button type="submit" className="btn" disabled={busy || !ai}>{ideas ? t.ideas.more : t.ideas.find}</button></div>
      </form>
      {busy && <p className="thinking" role="status"><i /><i /><i /><span>{t.ideas.searching(person.name)}</span></p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {ideas && ideas.length === 0 && <p className="muted">{t.ideas.none}</p>}
      {ideas && ideas.length > 0 && (
        <ul className="idea-list">
          {ideas.map((idea, i) => (
            <li key={idea.title} className="idea" style={{ animationDelay: `${i * 60}ms` }}>
              <h3>{idea.title}{idea.price !== null && <span className="muted" style={{ fontWeight: 500, fontSize: 14 }}> · {t.ideas.about(formatPrice(idea.price))}</span>}</h3>
              {idea.why && <p>{idea.why}</p>}
              {kept.includes(idea.title)
                ? <button type="button" className="btn btn-quiet btn-sm" disabled>{t.ideas.kept}</button>
                : <button type="button" className="btn btn-sm" disabled={keeping !== null} onClick={() => void keep(idea)}>{t.ideas.keep}</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
