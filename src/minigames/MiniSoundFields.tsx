import { useState } from 'react';
import { noteFor } from '../flash/suggest';
import { MiniSounds } from './MiniSounds';
import type { MiniGame, MiniKind } from './model';
import { beatsFrom, beatsProblem, saidAlike } from './soundRules';

// What a teacher sets for a game about sounds, under its words: a line on what to type, the syllables for Stress drums,
// and how each word is heard. A game that says nothing aloud shows only its line, and a word game shows nothing.

const TIPS: Partial<Record<MiniKind, string>> = {
  safari: 'Learners hear the word and look for it among similar words. Put commas between similar words: “bad, bird”.',
  drums: 'Write the syllables with hyphens, and the strong one in capitals: pho-TO-gra-pher.',
  potato: 'Learners say an answer aloud and pass the potato on. Nothing is recorded or checked. Add an example if you want to show them what to say.',
};

/** space: where the game's media are kept (media.ts): a class's id, "user:…", "share:…" or "doc:…". */
export function MiniSoundFields({ game, onChange, space }: { game: MiniGame; onChange: (g: MiniGame) => void; space: string }) {
  const tip = TIPS[game.game], alike = game.game === 'safari' ? game.items.flatMap((i) => saidAlike(i).map((o) => `“${i.w.trim()}” and “${o}”`)) : [];
  return <>
    {tip && <p className="hint">{tip}</p>}
    {alike.length > 0 && <ul className="mini-wrong">{alike.map((x) => <li key={x}>Some British or American speakers say {x} the same. Choose a word that sounds different to everyone.</li>)}</ul>}
    {game.game === 'drums' && <Syllables game={game} onChange={onChange} />}
    <MiniSounds game={game} onChange={onChange} space={space} />
  </>;
}

function Syllables({ game, onChange }: { game: MiniGame; onChange: (g: MiniGame) => void }) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const empty = game.items.filter((i) => i.w.trim() && !i.c.trim()), wrong = game.items.map((i) => ({ w: i.w.trim(), what: beatsProblem(i) })).filter((x) => x.what);
  const fill = async () => {
    setBusy(true); setSaid('');
    // From our own word lists, in the browser: nothing is sent anywhere, and no AI credits are used.
    const found = new Map<string, string>(), unknown: string[] = [];
    for (const w of new Set(empty.map((i) => i.w.trim()))) { const c = beatsFrom(w, (await noteFor(w)).ipa ?? ''); if (c) found.set(w, c); else unknown.push(w); }
    onChange({ ...game, items: game.items.map((i) => (i.c.trim() ? i : { ...i, c: found.get(i.w.trim()) ?? i.c })) });
    setBusy(false);
    setSaid((found.size ? 'Check them before you play. You can change any of them.' : '') + (unknown.length ? `${found.size ? ' ' : ''}We don’t know ${unknown.map((w) => `“${w}”`).join(', ')}. Type ${unknown.length === 1 ? 'its' : 'their'} syllables yourself.` : ''));
  };
  if (!empty.length && !wrong.length && !said) return null;
  return (
    <div className="mini-syllables">
      {empty.length > 0 && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void fill()}>{busy ? 'Finding the syllables…' : `Fill in the syllables of ${empty.length === 1 ? '1 word' : `${empty.length} words`}`}</button>}
      {said && <p className="hint" role="status">{said}</p>}
      {wrong.length > 0 && <ul className="mini-wrong">{wrong.map((x, i) => <li key={i}><b>{x.w}</b> {x.what}</li>)}</ul>}
    </div>
  );
}
