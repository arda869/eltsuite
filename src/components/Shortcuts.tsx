import { useEffect, useRef, useState } from 'react';
import { isMac, keyLabel } from '../lib/keys';
import { COMMANDS, label, pressed, placeNow, useKeys, type PlaceId, type ShortcutId } from '../lib/shortcuts';
import { PLACES, SHORTCUTS, isLetterKey, keysOf, type Shortcut } from '../lib/shortcutTable';
import { useAuth } from '../lib/auth';
import { Window } from './Window';

// The one “Keyboard shortcuts” window: ? anywhere nobody is writing, or its row in a menu. It shows the place the person
// is in, and every other place below when asked. Its rows come from lib/shortcutTable.ts. Mounted once, by AskHost.

type Row = { id: string; keys: string[]; what: string };
/** The rows of one place, as this person has them: none they can't use, and no letters when letters are off. */
export function rowsOf(place: PlaceId, { learner = false, letters = true, search = '' } = {}): Row[] {
  return (Object.keys(SHORTCUTS) as ShortcutId[]).filter((id) => { const s: Shortcut = SHORTCUTS[id]; return s.places.includes(place) && (!learner || s.all); })
    .map((id) => ({ id, keys: (id === 'search' && search ? [search] : keysOf(id, isMac)).filter((k) => letters || SHORTCUTS[id].places.includes('writing') || !isLetterKey(k)), what: SHORTCUTS[id].label }))
    .filter((r) => r.keys.length);
}
export const Keys = ({ keys }: { keys: string[] }) => <>{keys.map((k, i) => <span key={k} className="sc-keys">{i > 0 && <span className="sc-or">or</span>}{k.split(' ').map((x) => <kbd key={x}>{keyLabel(x)}</kbd>)}</span>)}</>;

const LEARNER_PLACES: PlaceId[] = ['everywhere', 'writing', 'chats', 'player', 'flashcards', 'games'];

let opener: ((places?: PlaceId[]) => void) | null = null;
export const openShortcuts = (...places: PlaceId[]) => opener?.(places.length ? places : undefined);

export function ShortcutsHost() {
  const [open, setOpen] = useState<PlaceId[] | null>(null), [all, setAll] = useState(false);
  const { combo, letter, letters } = useKeys();
  const learner = useAuth().profile?.role === 'learner';
  const back = useRef<HTMLElement | null>(null), shown = useRef(false);
  shown.current = !!open;
  useEffect(() => {
    const show = (at: PlaceId[]) => { back.current = document.activeElement as HTMLElement | null; setAll(false); setOpen(at); };
    opener = (at) => show(at ?? placeNow());
    const key = (e: KeyboardEvent) => {
      // A place with a list of its own (a video) answers first.
      if (e.defaultPrevented || e.repeat) return;
      if (shown.current ? e.key === '?' && !!document.querySelector('.sc-panel') : pressed(e, 'shortcuts')) { e.preventDefault(); if (shown.current) setOpen(null); else show(placeNow()); }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); opener = null; };
  }, []);
  const close = () => {
    setOpen(null);
    const el = back.current;
    back.current = null;
    window.setTimeout(() => el?.isConnected && el.focus({ preventScroll: true }), 0);
  };
  if (!open) return null;
  const here = [...new Set<PlaceId>([...open, 'everywhere'])].filter((p) => !learner || open.includes(p) || LEARNER_PLACES.includes(p));
  const rest = (learner ? LEARNER_PLACES : (Object.keys(PLACES) as PlaceId[])).filter((p) => !here.includes(p));
  const own = COMMANDS.filter((c) => c.id !== 'search' && combo[c.id]);
  const section = (p: PlaceId) => {
    const rows = rowsOf(p, { learner, letters, search: combo.search });
    if (p === 'everywhere') rows.push(...own.map((c) => ({ id: c.id, keys: [combo[c.id]!], what: c.group === 'Go to' ? `Go to ${c.label}` : c.group === 'New' ? `New: ${c.label}` : c.label })));
    if (!rows.length) return null;
    return (
      <section key={p} className="sc-place" aria-labelledby={'sc-' + p}>
        <h3 id={'sc-' + p}>{PLACES[p].title}</h3>
        {PLACES[p].note && !learner && <p className="hint">{PLACES[p].note}</p>}
        <dl>
          {rows.map((r) => (
            <div key={r.id} className="sc-row">
              <dt><Keys keys={r.keys} /></dt>
              <dd>{r.what}{(r.id === 'go' || r.id === 'make') && <span className="sc-letters">{COMMANDS.filter((c) => c.group === (r.id === 'go' ? 'Go to' : 'New')).map((c) => <span key={c.id}><kbd>{label(letter[c.id])}</kbd> {c.label}</span>)}</span>}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  };
  return (
    <Window steady title="Keyboard shortcuts" size="xl" className={'sc-panel' + (all ? ' is-all' : '')} initial="window" onClose={close}
      headActions={!learner && <a className="btn link small-btn" href="/settings#set-keyboard-shortcuts" onClick={() => setOpen(null)}>Change shortcuts</a>}
      actions={rest.length > 0 && <button type="button" className="btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show only this place' : 'Show every shortcut'}</button>}>
      <div className="sc-cols" tabIndex={0} aria-label="Shortcuts by place">
        {!letters && !learner && <p className="hint sc-off">Letter shortcuts are off. Turn them on in Settings.</p>}
        {here.map(section)}
        {all && rest.map(section)}
      </div>
    </Window>
  );
}
