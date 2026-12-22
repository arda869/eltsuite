import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { WinHead } from '../components/Window';
import { Select } from '../components/Select';
import { newId } from '../lib/tasks';
import { LanguageMaze, MazeSquares } from './MazeBoard';
import { HEADING_WORDS, MAZE_SIZES, MAZE_SOUNDS, MazeError, SOUND_TURNS, TURN_WORDS, guessSound, layoutOf, makeMaze, mazeProblems, mazeSettingsOf, neighbours, openKey, toggleWall, type MazeCheck, type MazeKind, type MazeLayout, type MazeSizeId, type MazeSound } from './maze';
import type { ActivityConfig } from './model';
import { configForLearner, initialActivity, stateForLearner, transition, type ActivityAction, type ActivityState } from './state';
import './mazeMaker.css';

// Make a maze in three steps: the kind and size, then the way out and the wrong turns, then the check.
// The maze is laid out as you type and checked after every change. A change that breaks it keeps the
// last maze that worked, so nothing is lost, and the maze can only be added once every check passes.

export type MazeWord = { id: string; text: string; sound?: MazeSound | null };
export type MazeDraft = { kind: MazeKind; size: MazeSizeId; heading: number; seed: number; path: MazeWord[]; wrong: MazeWord[]; layout: MazeLayout | null };

const sizeOf = (id: MazeSizeId) => MAZE_SIZES.find(s => s.id === id) ?? MAZE_SIZES[1];
const freshSeed = () => 1 + Math.floor(Math.random() * 99991);
const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** The maze an activity has now, as a draft: its own maze, the words of an older maze, or nothing yet. */
export function mazeDraftOf(c: ActivityConfig): MazeDraft {
  const title = (id: string) => c.items.find(i => i.id === id)?.title.trim() ?? '';
  const m = c.settings.maze, route = c.settings.mazePath ?? [];
  if (m) {
    const path = route.map((id, n) => ({ id, text: title(id), sound: m.kind === 'sounds' ? m.sounds?.[n] ?? null : undefined }));
    const wrong = m.cells.filter((id): id is string => !!id && !route.includes(id)).map(id => ({ id, text: title(id) }));
    const size = MAZE_SIZES.find(s => s.rows === m.rows && s.cols === m.cols)?.id ?? 'medium';
    return { kind: m.kind, size, heading: m.heading ?? 1, seed: m.seed, path, wrong, layout: layoutOf(m, route) };
  }
  // An older maze: its way out stays the way out, and its other words become wrong turns.
  const path = route.map(id => ({ id, text: title(id) })).filter(w => w.text);
  const wrong = c.items.filter(i => !route.includes(i.id) && i.title.trim()).map(i => ({ id: i.id, text: i.title.trim() }));
  const count = path.length + wrong.length;
  // Room for the words with some to spare, so the wrong turns have places to go.
  const size = count ? MAZE_SIZES.find(s => s.rows * s.cols >= count * 1.5)?.id ?? 'large' : 'medium';
  return { kind: 'words', size, heading: 1, seed: freshSeed(), path, wrong, layout: null };
}

/** Lays the draft out again. A draft that can't be laid out keeps no layout and says why. */
function laidOut(d: MazeDraft): { draft: MazeDraft; error: string } {
  const { rows, cols } = sizeOf(d.size), label = labelOf(d);
  try {
    const layout = makeMaze({
      kind: d.kind, rows, cols, path: d.path.map(w => w.id), wrong: d.wrong.map(w => w.id), label,
      ...(d.kind === 'sounds' ? { heading: d.heading, sounds: d.path.slice(0, -1).map(w => w.sound as MazeSound) } : {}),
    }, d.seed);
    return { draft: { ...d, layout }, error: '' };
  } catch (e) {
    if (e instanceof MazeError) return { draft: { ...d, layout: null }, error: e.message };
    throw e;
  }
}
const labelOf = (d: MazeDraft) => { const words = new Map([...d.path, ...d.wrong].map(w => [w.id, w.text])); return (id: string) => words.get(id) ?? ''; };

const CHECKS: { check: MazeCheck; label: (d: MazeDraft) => string }[] = [
  { check: 'route', label: d => { const all = d.path.length === 2 ? 'both' : `all ${d.path.length}`; return d.kind === 'sounds' ? `One way out, through ${all} phrases in order, each turn matching its sound` : `One way out, through ${all} words in order`; } },
  { check: 'wrong', label: d => d.wrong.length === 1 ? 'The wrong turn leads to a dead end' : d.wrong.length ? `All ${d.wrong.length} wrong turns lead to dead ends` : 'Every wrong turn leads to a dead end' },
  { check: 'words', label: () => 'Every word is in the maze once' },
  { check: 'fit', label: () => 'Fits on one A4 page with the instruction' },
];

function KindPicture({ kind }: { kind: MazeKind }) {
  return kind === 'words'
    ? <svg viewBox="0 0 136 40" aria-hidden="true"><g fill="none" stroke="currentColor">{[0, 1, 2, 3].map(i => <rect key={i} x={8 + i * 30} y="8" width="30" height="24" className={i < 2 ? 'on' : ''} strokeWidth=".8" />)}<path d="M8 8 H128 V32 H8 Z M38 8 V20 M98 20 V32" strokeWidth="2" /></g></svg>
    : <svg viewBox="0 0 136 40" aria-hidden="true"><path d="M20 30 H120 M50 6 V36 M90 6 V36" className="road" strokeWidth="6" fill="none" /><path d="M50 36 V30 H90" className="way" strokeWidth="3" fill="none" /><circle cx="90" cy="30" r="6" className="dot" strokeWidth="2" /></svg>;
}

function Tick({ state }: { state: 'ok' | 'no' | 'wait' }) {
  return <svg className={`mm-tick ${state}`} viewBox="0 0 20 20" aria-hidden="true">{state === 'ok' ? <><circle cx="10" cy="10" r="9" /><path d="m6 10.4 2.7 2.6L14.2 7.4" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></> : state === 'no' ? <><circle cx="10" cy="10" r="9" /><path d="M7 7l6 6M13 7l-6 6" fill="none" strokeWidth="2" strokeLinecap="round" /></> : <circle cx="10" cy="10" r="8" fill="none" strokeWidth="1.5" strokeDasharray="3 3" />}</svg>;
}

// The words for one list, as chips: type and press Enter to add one; paste a list to add a group, after a check.
function WordList({ label, hint, words, numbered, onAdd, onRemove, inputLabel, sounds, onSound, wordsElsewhere }: {
  label: string; hint: string; words: MazeWord[]; numbered?: boolean; inputLabel: string;
  onAdd: (texts: string[], where?: 'path' | 'wrong') => void; onRemove: (id: string) => void;
  sounds?: boolean; onSound?: (id: string, sound: MazeSound | null) => void; wordsElsewhere: string[];
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [pasted, setPasted] = useState<string[] | null>(null);
  const used = new Set([...words.map(w => norm(w.text)), ...wordsElsewhere.map(norm)]);
  const add = () => {
    const t = text.trim(); if (!t) return;
    if (used.has(norm(t))) { setNote(`‘${t}’ is already in the maze. Use each word once.`); return; }
    onAdd([t]); setText(''); setNote('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); add(); }
    else if (e.key === 'Backspace' && !text && words.length) onRemove(words[words.length - 1].id);
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const parts = e.clipboardData.getData('text').split(/\r?\n|\t|;|,|→|->/).map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) return;
    e.preventDefault(); setPasted(parts); setNote('');
  };
  const fresh = (pasted ?? []).filter((t, n, all) => !used.has(norm(t)) && all.findIndex(x => norm(x) === norm(t)) === n);
  return <div className="mm-list">
    <div className="mm-list-head"><b>{label}</b><span className="hint">{hint}</span></div>
    {sounds ? <ol className="mm-rows">{words.map((w, n) => <li key={w.id}>
      <span className="mm-n">{n + 1}</span><span className="mm-row-word">{w.text}</span>
      {n < words.length - 1
        ? <Select value={(w.sound ?? '') as MazeSound | ''} label={`Linking sound in ‘${w.text}’`} placeholder="Choose the sound" className="mm-sound" options={MAZE_SOUNDS.map(s => ({ v: s, label: `${s} · ${TURN_WORDS[SOUND_TURNS[s]]}` }))} onChange={v => onSound?.(w.id, (v || null) as MazeSound | null)} />
        : <span className="mm-finish">Finish</span>}
      <button type="button" className="mm-x" aria-label={`Remove ‘${w.text}’`} onClick={() => onRemove(w.id)}>×</button>
    </li>)}</ol> : null}
    <div className={`mm-chips ${numbered ? 'way' : 'wrong'}`} onClick={e => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
      {!sounds && words.map((w, n) => <span key={w.id} className="mm-chip">{numbered && <em>{n + 1}</em>}{w.text}<button type="button" className="mm-x" aria-label={`Remove ‘${w.text}’`} onClick={e => { e.stopPropagation(); onRemove(w.id); }}>×</button></span>)}
      <input value={text} aria-label={inputLabel} placeholder={words.length ? 'Type and press Enter…' : 'Type a word and press Enter…'} onChange={e => { setText(e.target.value); setNote(''); }} onKeyDown={onKey} onPaste={onPaste} onBlur={() => text.trim() && add()} />
    </div>
    {note && <p className="mm-note" role="status">{note}</p>}
    {pasted && <div className="mm-paste" role="group" aria-label="Pasted words">
      <p>{fresh.length ? <>Add these {fresh.length} in this order? <span className="mm-paste-words">{fresh.join(' · ')}</span></> : 'These words are already in the maze.'}{fresh.length < pasted.length && fresh.length > 0 ? ' Words already in the maze are left out.' : ''}</p>
      <span className="mm-paste-acts">
        {fresh.length > 0 && <button type="button" className="btn primary small-btn" onClick={() => { onAdd(fresh, 'path'); setPasted(null); }}>Add to the way out</button>}
        {fresh.length > 0 && <button type="button" className="btn small-btn" onClick={() => { onAdd(fresh, 'wrong'); setPasted(null); }}>Add as wrong turns</button>}
        <button type="button" className="btn small-btn" onClick={() => setPasted(null)}>Don’t add them</button>
      </span>
    </div>}
  </div>;
}

const SIDES = ['above', 'on the right', 'below', 'on the left'];

// mode: a new maze, a change to a made one, or a new maze from an older maze's words.
export function MazeMaker({ start, where, mode, onAdd, onCancel }: { start: MazeDraft; where?: string; mode: 'new' | 'change' | 'older'; onAdd: (d: MazeDraft & { layout: MazeLayout }) => void; onCancel: () => void }) {
  const [first] = useState(() => start.layout ? { draft: start, error: '' } : start.path.length >= 2 && start.wrong.length ? laidOut(start) : { draft: start, error: '' });
  const [draft, setDraft] = useState<MazeDraft>(first.draft);
  const [error, setError] = useState(first.error);
  const [good, setGood] = useState<MazeDraft | null>(null);
  const [picked, setPicked] = useState(-1);
  const [trying, setTrying] = useState<ActivityState | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const label = labelOf(draft);
  const started = draft.path.length >= 2 && draft.wrong.length >= 1;

  // Every change to what is in the maze lays it out again; changing a word's spelling only checks it again.
  const change = (next: MazeDraft, relayout = true) => {
    setPicked(-1); setTrying(null);
    if (!relayout) { setDraft(next); return; }
    const made = laidOut(next);
    setDraft(made.draft); setError(made.error);
  };
  const problems = draft.layout ? mazeProblems(draft.layout, { label, wrong: draft.wrong.map(w => w.id), fit: true }) : [];
  const ok = !!draft.layout && !error && !problems.length;
  useEffect(() => { if (ok) setGood(draft); }, [ok, draft]);
  // What the preview shows: this maze, or while it doesn't work, the last one that did.
  const shown = draft.layout ?? good?.layout ?? null;
  const showingOld = !draft.layout && !!good?.layout;
  const shownLabel = showingOld && good ? labelOf(good) : label;
  const bad = new Set(problems.flatMap(p => p.squares));

  const addWords = (list: 'path' | 'wrong') => (texts: string[], where: 'path' | 'wrong' = list) => {
    const words = texts.map(text => ({ id: newId(), text, ...(draft.kind === 'sounds' && where === 'path' ? { sound: guessSound(text) } : {}) }));
    change({ ...draft, [where]: [...draft[where], ...words] });
  };
  const remove = (id: string) => change({ ...draft, path: draft.path.filter(w => w.id !== id), wrong: draft.wrong.filter(w => w.id !== id) });
  const setKind = (kind: MazeKind) => kind !== draft.kind && change({ ...draft, kind, path: draft.path.map(w => ({ ...w, sound: kind === 'sounds' ? w.sound ?? guessSound(w.text) : undefined })) });
  const setWord = (id: string, text: string) => change({ ...draft, path: draft.path.map(w => w.id === id ? { ...w, text } : w), wrong: draft.wrong.map(w => w.id === id ? { ...w, text } : w) }, false);
  const wall = (a: number, b: number) => { if (!draft.layout) return; setTrying(null); setDraft({ ...draft, layout: toggleWall(draft.layout, a, b) }); };
  const goBack = () => { if (!good) return; setDraft(good); setError(''); setPicked(-1); setTrying(null); };

  // Try it as a learner: the real maze, played here and kept nowhere.
  const tryConfig = (l: MazeLayout): ActivityConfig => ({ id: 'maze-try', kind: 'languageMaze', instruction: '', settings: { mode: 'class', ...mazeSettingsOf({ ...l, kind: draft.kind, heading: draft.heading, seed: draft.seed }) }, items: l.cells.filter((k): k is string => !!k).map(id => ({ id, title: label(id) })) });
  const people = [{ id: 'try-a', name: 'Learner A' }];
  const tryIt = () => { if (!ok || !draft.layout) return; const c = tryConfig(draft.layout); setPicked(-1); setTrying(transition(c, initialActivity(c, people), { type: 'start' }, { id: 'teacher', teacher: true }, Date.now())); };
  const trySend = (a: ActivityAction) => { if (!trying || !draft.layout) return; try { setTrying(transition(tryConfig(draft.layout), trying, a, { id: 'try-a', teacher: false }, Date.now())); } catch { /* a step the maze doesn't allow */ } };

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest?.('[role=listbox], .sel-list')) { if (picked >= 0) setPicked(-1); else onCancel(); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [picked, onCancel]);
  useEffect(() => { dialog.current?.querySelector<HTMLElement>('[role=radio][aria-checked=true]')?.focus(); }, []);

  const routeIndex = (i: number) => shown ? shown.route.indexOf(i) : -1;
  const look = (i: number) => {
    const id = shown?.cells[i] ?? null, n = routeIndex(i);
    if (id === null) return {};
    const word = shownLabel(id) || '…';
    return {
      className: `${n >= 0 ? 'on' : 'off'} ${picked === i ? 'picked' : ''} ${bad.has(i) && !showingOld ? 'problem' : ''}`,
      content: <>{n === 0 && <small className="ca-mz-end">Start</small>}{n === shown!.route.length - 1 && <small className="ca-mz-end">Finish</small>}<span className="ca-mz-word">{word}</span>{n >= 0 && <span className="ca-mz-step" aria-hidden="true">{n + 1}</span>}</>,
      label: `${n === 0 ? 'Start: ' : n === shown!.route.length - 1 ? 'Finish: ' : n > 0 ? `Way out, step ${n + 1}: ` : 'Wrong turn: '}${word}. Change this square.`,
      onClick: showingOld ? undefined : () => setPicked(picked === i ? -1 : i), pressed: picked === i,
    };
  };

  const square = picked >= 0 && draft.layout ? picked : -1;
  const squareId = square >= 0 ? draft.layout!.cells[square] : null;
  // A square's word, and its walls onto the squares next to it that have words (an empty square is always closed).
  const edit = square >= 0 && squareId && draft.layout ? <div className="mm-square" role="group" aria-label={`Change ‘${label(squareId)}’`}>
    <div className="mm-square-head"><b>‘{label(squareId)}’</b><span className="hint">{routeIndex(square) === 0 ? 'Start' : routeIndex(square) === draft.layout.route.length - 1 ? 'Finish' : routeIndex(square) > 0 ? `Way out, step ${routeIndex(square) + 1}` : 'Wrong turn'}</span><button type="button" className="btn small-btn" onClick={() => setPicked(-1)}>Done</button></div>
    <label className="field mm-square-word"><span>Word</span><input key={squareId} defaultValue={label(squareId)} onBlur={e => e.target.value.trim() && e.target.value !== label(squareId) && setWord(squareId, e.target.value.trim())} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
    <div className="mm-walls">{neighbours(square, draft.layout.rows, draft.layout.cols).map((to, side) => {
      if (to < 0 || draft.layout!.cells[to] === null) return null;
      const open = draft.layout!.open.includes(openKey(square, to));
      return <button key={side} type="button" className={`btn small-btn ${open ? 'open' : ''}`} onClick={() => wall(square, to)}>{open ? `Close the way ${SIDES[side]}, to ‘${label(draft.layout!.cells[to]!)}’` : `Open a way ${SIDES[side]}, to ‘${label(draft.layout!.cells[to]!)}’`}</button>;
    })}</div>
  </div> : null;

  const checkState = (check: MazeCheck): 'ok' | 'no' | 'wait' => !started || (error && !draft.layout) ? 'wait' : problems.some(p => p.check === check) ? 'no' : 'ok';
  const firstProblem = error || problems[0]?.message || '';
  const tryC = trying && draft.layout ? tryConfig(draft.layout) : null;

  let preview: ReactNode;
  if (tryC && trying) preview = <div className="mm-try"><LanguageMaze c={configForLearner(tryC, trying, 'try-a')} s={stateForLearner(tryC, trying, 'try-a')} person="try-a" teacher={false} canAct send={trySend} body={i => i.title} /></div>;
  else if (shown) preview = <div className={`mm-preview ${showingOld ? 'old' : ''}`}>
    {showingOld && <p className="mm-old-note">This is your last maze that worked.</p>}
    <MazeSquares rows={shown.rows} cols={shown.cols} cells={shown.cells} walled isOpen={(a, b) => shown.open.includes(openKey(a, b))} look={look} label="Your maze" className="mm-grid" />
  </div>;
  else preview = <div className="mm-empty"><p>Your maze appears here.</p><p className="hint">{draft.path.length < 2 ? `Type at least two ${draft.kind === 'sounds' ? 'phrases' : 'words'} for the way out, in order.` : 'Add at least one wrong turn.'}</p></div>;

  return createPortal(<div className="scrim mm-scrim" role="presentation" onMouseDown={e => e.target === e.currentTarget && onCancel()}>
    <div ref={dialog} className="dialog mm-dialog" role="dialog" aria-modal="true" aria-labelledby="mm-title">
      <WinHead id="mm-title" kicker={where ? `In “${where}”` : 'Language maze'} title={mode === 'change' ? 'Change the maze' : 'Make a maze'} icon={<MazeIcon />} onClose={onCancel} />
      <div className="mm-body">
        <div className="mm-left">
          <section className="mm-step" aria-labelledby="mm-s1"><h3 id="mm-s1"><i>1</i>The kind and size</h3>
            <div className="mm-kinds" role="radiogroup" aria-label="What kind of maze?">
              {([['words', 'Word maze', 'Step only on the right words.'], ['sounds', 'Sound maze', 'Turn by the sound that links the words.']] as const).map(([k, name, about]) =>
                <button key={k} type="button" role="radio" aria-checked={draft.kind === k} className={`mm-kind ${draft.kind === k ? 'on' : ''}`} onClick={() => setKind(k)}><KindPicture kind={k} /><b>{name}</b><small>{about}</small></button>)}
            </div>
            <div className="mm-size"><span className="mm-label">Size</span><span className="seg small-seg" role="radiogroup" aria-label="Size">{MAZE_SIZES.map(s => <button key={s.id} type="button" role="radio" aria-checked={draft.size === s.id} className={draft.size === s.id ? 'on' : ''} onClick={() => s.id !== draft.size && change({ ...draft, size: s.id })}>{s.label}</button>)}</span></div>
            {draft.kind === 'sounds' && <div className="mm-size"><span className="mm-label">At Start, learners face</span><Select value={String(draft.heading) as '0' | '1' | '2' | '3'} label="At Start, learners face" options={HEADING_WORDS.map((w, n) => ({ v: String(n) as '0' | '1' | '2' | '3', label: w[0].toUpperCase() + w.slice(1) }))} onChange={v => change({ ...draft, heading: Number(v) })} /></div>}
          </section>
          <section className="mm-step" aria-labelledby="mm-s2"><h3 id="mm-s2"><i>2</i>The way out and the wrong turns</h3>
            <WordList label={draft.kind === 'sounds' ? 'The way out, in order' : 'The way out, in order'} hint={draft.kind === 'sounds' ? 'One phrase in each box. Choose the sound that links its words: it says which way to turn.' : 'One word or phrase in each box. Learners step on these.'} inputLabel="Add to the way out" numbered sounds={draft.kind === 'sounds'} words={draft.path} wordsElsewhere={draft.wrong.map(w => w.text)} onAdd={addWords('path')} onRemove={remove} onSound={(id, sound) => change({ ...draft, path: draft.path.map(w => w.id === id ? { ...w, sound } : w) })} />
            <WordList label="Wrong turns" hint="Things that look right but aren’t. Each one is a dead end." inputLabel="Add a wrong turn" words={draft.wrong} wordsElsewhere={draft.path.map(w => w.text)} onAdd={addWords('wrong')} onRemove={remove} />
          </section>
        </div>
        <section className="mm-right" aria-labelledby="mm-s3">
          <div className="mm-right-head"><h3 id="mm-s3"><i>3</i>{trying ? 'As a learner' : 'Check and preview'}</h3>
            {trying ? <button type="button" className="btn small-btn" onClick={() => setTrying(null)}>Back to the maze</button> : <>
              <button type="button" className="btn small-btn" disabled={!started} onClick={() => change({ ...draft, seed: freshSeed() })}><DiceIcon />Another layout</button>
              <button type="button" className="btn small-btn" disabled={!ok} onClick={tryIt}><PlayIcon />Try it as a learner</button></>}
          </div>
          {preview}
          {!trying && edit}
          {!trying && <ul className="mm-checks" aria-label="Checks">{CHECKS.map(({ check, label: say }) => { const s = checkState(check); return <li key={check} className={s}><Tick state={s} /><span>{say(draft)}</span><span className="sr-only">{s === 'ok' ? ': passed' : s === 'no' ? ': not yet' : ''}</span></li>; })}</ul>}
          {!trying && started && firstProblem && <div className="mm-problem" role="alert"><p>{firstProblem}</p>{good && <button type="button" className="btn small-btn" onClick={goBack}>Go back to the last working maze</button>}</div>}
          {!trying && ok && <p className="hint">Want to change a square? Click it to change its word or open a wall. The maze is checked again after every change.</p>}
        </section>
      </div>
      <div className="dialog-actions mm-foot">
        <span className="hint">On screen, learners choose the way with arrows. On paper, they draw it.</span>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn primary" disabled={!ok} onClick={() => ok && draft.layout && onAdd({ ...draft, layout: draft.layout })}>{mode === 'new' ? 'Add the maze' : 'Save the maze'}</button>
      </div>
    </div>
  </div>, document.body);
}

export function MazeIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h16v16H4zM4 9h6M14 4v5h-4M20 14h-6v6M9 20v-6h-5" /></svg>;
}
function DiceIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="9" cy="9" r="1.3" fill="currentColor" stroke="none" /><circle cx="15" cy="15" r="1.3" fill="currentColor" stroke="none" /><circle cx="15" cy="9" r="1.3" fill="currentColor" stroke="none" /><circle cx="9" cy="15" r="1.3" fill="currentColor" stroke="none" /></svg>;
}
function PlayIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" /></svg>;
}

/** A short line about a made maze, for the editor. */
export function mazeSummary(c: ActivityConfig) {
  const m = c.settings.maze; if (!m) return '';
  const way = c.settings.mazePath?.length ?? 0, wrong = m.cells.filter(Boolean).length - way;
  return `${m.kind === 'sounds' ? 'Sound maze' : 'Word maze'} · ${m.rows} × ${m.cols} · ${way} on the way out · ${wrong} wrong ${wrong === 1 ? 'turn' : 'turns'}`;
}
