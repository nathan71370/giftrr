import { useEffect, useRef, useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { api } from '../api.ts';
import { t } from '../i18n.ts';
import { ReceivedLines, useMask } from '../components/GiftBits.tsx';
import { formatPrice, parsePrice, priceInput } from '../labels.ts';
import { go } from '../nav.ts';
import { appStore, useApp } from '../state.ts';
import { fold, nextBirthday, nextOccasion, OCCASIONS, type Idea, type Occasion } from '../types.ts';

export function Ideas({ personId }: { personId?: number }) {
  const people = useApp((s) => s.people);
  const today = useApp((s) => s.today);
  const ai = useApp((s) => s.ai);
  const gifts = useApp((s) => s.gifts);
  const allReceived = useApp((s) => s.received);
  const mask = useMask();
  const person = people.find((p) => p.id === personId) ?? people[0];
  const [occasion, setOccasion] = useState<Occasion | ''>('');
  const [budget, setBudget] = useState('');
  const [hint, setHint] = useState('');
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  // When the ideas on screen were suggested (ms); `null` while there is none.
  const [at, setAt] = useState<number | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<string | null>(null);
  // La personne affichée, pour écarter une réponse arrivée après qu'on en a changé.
  const current = useRef(person?.id);
  current.current = person?.id;

  // Someone in hidden mode: nothing about their gifts shows up unasked, not even last time's ideas.
  const masked = person ? mask.person(person.id) : false;
  // Changing person clears the previous one's ideas, then brings back the ones the AI suggested last time
  // for this person, with what was asked: no need to ask the AI again.
  useEffect(() => {
    setIdeas(null); setAt(null); setKept([]); setError(null);
    const id = person?.id;
    if (id === undefined || masked) return;
    api.savedIdeas(id).then((saved) => {
      if (current.current !== id || saved.at === null || saved.ideas.length === 0) return;
      setIdeas(saved.ideas); setAt(saved.at);
      setOccasion(saved.occasion ?? ''); setBudget(saved.budget !== null ? priceInput(saved.budget) : ''); setHint(saved.hint ?? '');
    }).catch(() => { /* the page still works without them */ });
  }, [person?.id, masked]);

  if (!person) return <div className="empty"><p>{t.ideas.needPerson}</p><a className="btn" href="#/personnes">{t.ideas.seePeople}</a></div>;

  const noBirthday = occasion === 'birthday' && !nextBirthday(person, today);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = parsePrice(budget);
    if (b === undefined) { setError(t.errors.budget); return; }
    const before = { ideas, at };
    setBusy(true); setError(null); setIdeas(null); setKept([]);
    try {
      const res = await api.ideas({ personId: person.id, occasion: occasion || undefined, budget: b ?? undefined, hint: hint.trim() || undefined });
      if (current.current === person.id) { setIdeas(res.ideas); setAt(res.ideas.length > 0 ? Date.now() : null); }
    } catch (err) {
      // The ideas from before are still kept on the server: they come back on screen.
      if (current.current === person.id) { setError(err instanceof Error ? err.message : t.errors.ai); setIdeas(before.ideas); setAt(before.at); }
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
  const clear = () => {
    setIdeas(null); setAt(null); setKept([]);
    api.clearIdeas(person.id).catch(() => { /* they will simply still be there next time */ });
  };
  // An idea is "kept" once it sits in the person's gifts, even if that was on an earlier visit.
  const mine = new Set(gifts.filter((g) => g.personIds.includes(person.id)).map((g) => fold(g.title)));
  const isKept = (idea: Idea) => kept.includes(idea.title) || mine.has(fold(idea.title));
  const suggested = nextOccasion(person, today).occasion;
  const received = allReceived.filter((r) => r.personIds.includes(person.id));

  return (
    <div className="page">
      {!ai && <p className="note">{t.ideas.aiOff[0]}<code>LLM_API_KEY</code>{t.ideas.aiOff[1]}</p>}
      <form className="ideas-form form" onSubmit={ask}>
        <div className="form-row3">
          <label><span>{t.ideas.who}</span>
            <Select value={String(person.id)} onChange={(v) => go(`#/idees/${v}`)} options={people.map((p) => ({ value: String(p.id), label: p.name }))} />
          </label>
          <label><span>{t.ideas.occasion}</span>
            <Select
              value={occasion}
              onChange={(v) => setOccasion(v as Occasion | '')}
              options={[{ value: '', label: t.ideas.any }, ...OCCASIONS.map((o) => ({ value: o, label: `${t.occasion[o]}${o === suggested ? t.ideas.next : ''}` }))]}
            />
          </label>
          <label><span>{t.ideas.budget}</span><input className="field" inputMode="decimal" placeholder={formatPrice(50)} value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
        </div>
        <label><span>{t.ideas.wish}</span><input className="field" placeholder={t.ideas.wishExample} maxLength={300} value={hint} onChange={(e) => setHint(e.target.value)} /></label>
        {noBirthday && <p className="muted hint" style={{ margin: 0 }}>{t.ideas.noBirthday(person.name)}</p>}
        {!person.tastes && <p className="muted hint" style={{ margin: 0 }}>{t.ideas.tip(person.name)[0]}<a className="link" href={`#/personne/${person.id}`}>{t.ideas.tip(person.name)[1]}</a>{t.ideas.tip(person.name)[2]}</p>}
        <div><button type="submit" className="btn" disabled={busy || !ai}>{ideas ? t.ideas.more : t.ideas.find}</button></div>
      </form>
      {busy && <p className="thinking" role="status"><i /><i /><i /><span>{t.ideas.searching(person.name)}</span></p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {ideas && ideas.length === 0 && <p className="muted">{t.ideas.none}</p>}
      {ideas && ideas.length > 0 && at !== null && (
        <p className="muted hint ideas-saved">{t.ideas.savedOn(new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'long' }).format(new Date(at)))} · <button type="button" className="link" onClick={clear}>{t.ideas.clear}</button></p>
      )}
      {ideas && ideas.length > 0 && (
        <ul className="idea-list">
          {ideas.map((idea, i) => (
            <li key={idea.title} className="idea" style={{ animationDelay: `${i * 60}ms` }}>
              <h3>{idea.title}{idea.price !== null && <span className="muted" style={{ fontWeight: 500, fontSize: 14 }}> · {t.ideas.about(formatPrice(idea.price))}</span>}</h3>
              {idea.why && <p>{idea.why}</p>}
              {isKept(idea)
                ? <button type="button" className="btn btn-quiet btn-sm" disabled>{t.ideas.kept}</button>
                : <button type="button" className="btn btn-sm" disabled={keeping !== null} onClick={() => void keep(idea)}>{t.ideas.keep}</button>}
            </li>
          ))}
        </ul>
      )}
      {received.length > 0 && (
        <section className="surface-block">
          <div className="block-head"><h2>{t.received.reminder(person.name)}</h2></div>
          <ReceivedLines list={received} from={person.id} />
        </section>
      )}
    </div>
  );
}
