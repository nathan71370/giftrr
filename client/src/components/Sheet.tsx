import { useEffect, useRef } from 'react';
import { t } from '../i18n.ts';

const Cross = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
);

function useEscape(onClose: () => void) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    // Ne pas voler le focus au champ qui l'a demandé (autoFocus).
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return panel;
}

/** Volet qui glisse depuis la droite. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }) {
  const panel = useEscape(onClose);
  return (
    <div className="sheet-wrap">
      <button type="button" className="sheet-scrim" aria-label={t.close} onClick={onClose} />
      <aside className="sheet" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="sheet-close" onClick={onClose} aria-label={t.close}><Cross /></button>
        <header className="sheet-head"><h2>{title}</h2></header>
        {children}
      </aside>
    </div>
  );
}

/** Petite fenêtre centrée, pour un geste court. */
export function Pop({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }) {
  const panel = useEscape(onClose);
  return (
    <div className="pop-wrap">
      <button type="button" className="sheet-scrim" aria-label={t.close} onClick={onClose} />
      <section className="pop" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="sheet-close" onClick={onClose} aria-label={t.close}><Cross /></button>
        <h2 style={{ paddingRight: 40 }}>{title}</h2>
        {children}
      </section>
    </div>
  );
}
