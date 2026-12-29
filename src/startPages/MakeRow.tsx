import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Chevron } from '../components/Chevron';
import { cardsThatFit } from './catalogue';
import { setStartPrefs, useStartPrefs } from './prefs';
import './start-pages.css';

// The row at the top of an app's start page: blank first, then ready-made files shown as what they open
// as. It knows nothing about any app: give it cards (their picture is whatever you draw, with TemplatePage
// for ELT Suite's templates) and it does the rest: whole cards only, however wide the page is, a row to
// swipe on a phone, and folding away for good (kept with the teacher's profile under `app`).

export type MakeCard = { id: string; name: string; about: string; /** Under the name. */ under?: ReactNode; art: ReactNode; /** It opens a menu first. */ menu?: boolean; /** The app it is for, on a page with several. */ colour?: string; onPick: (el: HTMLElement) => void; /** Always in the row, on a second line if it has to be. */ keep?: boolean };

export function MakeRow({ app, title, cards, more, actions, busy, onNear, kinds, across, things = 'templates' }: { app: string; title: string; /** What Show and Hide are about, when the cards aren’t templates. */ things?: string; cards: MakeCard[]; /** The pointer or the keyboard has come to the row. */ onNear?: () => void; /** Opens every template. */ more?: () => void; /** Always this many on one line, sharing its width: what every group needs, so no card is left alone under the others. */ across?: number; /** The app's own buttons, at the right. */ actions?: ReactNode; busy?: boolean; /** Groups to choose from above the cards, when there are many. */ kinds?: { label: string; list: { k: string; name: string }[]; on: string; onPick: (k: string) => void } }) {
  const folded = !!useStartPrefs().folded[app];
  const id = useId();
  const row = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState(cards.length);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    // Cards on two lines share the width, so theirs says nothing about how many fit on one.
    const read = () => setFit(across ? (el.clientWidth >= 880 ? across : 0) : window.matchMedia('(max-width: 640px)').matches ? cards.length : cardsThatFit(el.clientWidth, (el.classList.contains('wraps') ? 0 : el.querySelector('li')?.offsetWidth) || (window.matchMedia('(max-width: 1024px)').matches ? 176 : undefined)));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [folded, cards.length, across]);
  const show = across ? (fit ? across : cards.length) : Math.max(fit, cards.filter((c) => c.keep).length);
  return (
    <section className={'mk-make' + (folded ? ' folded' : '')} aria-labelledby={id} onPointerEnter={onNear} onFocus={onNear}>
      <header className="mk-make-h">
        <h2 id={id}>{title}</h2>
        <button type="button" className="mk-fold" aria-expanded={!folded} aria-controls={id + 'r'} onClick={() => setStartPrefs({ fold: [app, !folded] })}>
          {folded ? `Show ${things}` : `Hide ${things}`}<Chevron open={!folded} />
        </button>
        <span className="mk-grow" />
        {more && <button type="button" className="btn ghost mk-more" aria-haspopup="dialog" onClick={more}>More templates</button>}
        {actions}
      </header>
      {!folded && kinds && kinds.list.length > 1 && (
        <div className="mk-kinds" role="group" aria-label={kinds.label}>
          {kinds.list.map((g) => <button key={g.k} type="button" aria-pressed={kinds.on === g.k} onClick={() => { kinds.onPick(g.k); row.current?.scrollTo?.({ left: 0 }); }}>{g.name}</button>)}
        </div>
      )}
      {!folded && (
        <ul style={across ? { ['--n' as string]: across } : undefined} className={'mk-cards' + (across ? (fit ? ' across' : ' slides') : show > fit ? ' wraps' : fit < cards.length ? ' full' : '')} id={id + 'r'} ref={row}>
          {cards.slice(0, show).map((c) => (
            <li key={c.id} style={c.colour ? { ['--app' as string]: c.colour } : undefined}>
              <button type="button" className="mk-card" disabled={busy} aria-haspopup={c.menu ? 'menu' : undefined} onClick={(e) => c.onPick(e.currentTarget)}>
                <span className="mk-tile">{c.art}</span>
                <b>{c.name}</b>
                {c.under}
                <span className="mk-about">{c.about}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
