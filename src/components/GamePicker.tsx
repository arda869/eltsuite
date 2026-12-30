import { usePhone } from '../lib/useMedia';
import { useMemo, useState } from 'react';
import { Window } from './Window';
import { gameForLesson, gameInFile } from '../minigames/fromFile';
import { miniNeeds } from '../minigames/needs';
import { lookOf, miniName, newMini, type MiniGame } from '../minigames/model';
import { pictureOf } from '../minigames/worlds';
import { WORD_SETS } from '../startPages/wordSets';
import { useMyDocs } from '../lib/sharedDocs';
import './game-card.css';

// A minigame for a message: one from My Files, or one of our examples as it is. What is chosen goes in the writing box,
// as a copy with its pictures and recordings, to send with words round it.

type Row = { id: string; title: string; about: string; game: MiniGame; get: () => Promise<MiniGame> };

export function GamePicker({ uid, space, onPick, onClose }: { uid: string; /** “chat:…” */ space: string; onPick: (g: MiniGame) => void; onClose: () => void }) {
  const phone = usePhone(); // the games first, not the keyboard
  const files = useMyDocs(uid), [q, setQ] = useState(''), [on, setOn] = useState<Row | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mine = useMemo<Row[]>(() => [...(files.mine ?? [])].filter((d) => d.kind === 'minigame' && d.mini && !d.deletedAt && !miniNeeds(gameInFile(d)))
    .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))
    .map((d) => ({ id: d.id, title: d.title, about: miniName(d.mini!.game), game: gameInFile(d), get: () => gameForLesson(d, space) })), [files.mine, space]);
  const examples = useMemo<Row[]>(() => WORD_SETS.map((s) => { const blank = newMini(s.game), game = { ...blank, title: s.name, items: s.items, settings: { ...blank.settings, ...s.settings } }; return { id: 'set-' + s.id, title: s.name, about: `${miniName(s.game)} · ${s.level}`, game, get: async () => game }; }), []);
  const words = q.trim().toLowerCase(), fits = (r: Row) => `${r.title} ${r.about}`.toLowerCase().includes(words);
  const parts = [{ h: 'My Files', rows: mine.filter(fits) }, { h: 'Examples', rows: examples.filter(fits) }];
  const go = async () => {
    if (!on || busy) return;
    setBusy(true); setError('');
    try { onPick(await on.get()); } catch (e) { console.error(e); setError(`We couldn’t add “${on.title}”. Check your connection and try again.`); setBusy(false); }
  };
  return (
    <Window title="Add a minigame" initial={phone ? 'window' : undefined} size="lg" steady onClose={onClose} closeDisabled={busy}
      note={error ? <span className="error" role="alert">{error}</span> : on ? 'Your message gets a copy of the game. If you change the file later, the copy stays the same.' : 'Choose a game'}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={!on || busy} onClick={() => void go()}>{busy ? 'Adding…' : 'Add to the message'}</button>
      </>}>
      <input type="search" data-autofocus={phone ? undefined : ''} aria-label="Search minigames" placeholder="Search minigames" value={q} onChange={(e) => setQ(e.target.value)} />
      {parts.map(({ h, rows }) => (rows.length > 0 || (h === 'My Files' && !words)) && [
        <h3 key={h} className="gp-h">{h}</h3>,
        rows.length ? <div key={h + 'g'} className="gp-grid" role="group" aria-label={h}>
          {rows.map((r) => <button key={r.id} type="button" className="gp-card" aria-pressed={on?.id === r.id} disabled={busy} onClick={() => setOn(r)}><img src={pictureOf(r.game.game, lookOf(r.game))} alt="" loading="lazy" /><b>{r.title}</b><span>{r.about}</span></button>)}
        </div> : <p key={h + 'n'} className="hint">{files.mine === null ? 'Opening My Files…' : 'No minigames ready to play yet. Minigames you make appear here.'}</p>,
      ])}
      {!!words && parts.every((x) => !x.rows.length) && <p className="hint">Nothing matches “{q.trim()}”. Try another word.</p>}
    </Window>
  );
}
