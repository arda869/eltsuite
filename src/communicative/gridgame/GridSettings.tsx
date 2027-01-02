import { tapWords } from '../../lib/tapWords';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { usePrepare, WRITING } from '../../lib/aiVoice';
import { linesToSay } from '../../lib/sayAloud';
import { NSelect } from '../../components/Select';
import { Window } from '../../components/Window';
import { MINI_LOOKS } from '../../minigames/model';
import type { ActivityConfig, ActivitySettings } from '../model';
import { SpeakingNote } from '../SpeakingNote';
import { GRID, gridSpoken, gridWords, validateGrid } from './game';
import { fitted, pointsOf, type Point } from './pictures';
import { SECRET } from './secret';
import { cellId, GRID_PATTERNS, GRID_SETS, GRID_TENSES, madeSentence, sentenceAt, type GridPattern, type GridTense } from './sentences';
import { mostShips, usualShips } from './ships';
import './gridSettings.css';

// Battleships and Secret picture in the right-hand pane: what learners say, every square's sentence, the game's size and
// limits, the secret pictures, and the voice a learner on their own plays against.
type Update = (patch: Partial<ActivitySettings>) => void;
const FORMS = { yes: 'Positive', not: 'Negative', ask: 'Question' } as const;

export function GridSettings({ config: c, update, onExample }: { config: ActivityConfig; update: Update; onExample?: (id: string) => void }) {
  const s = c.settings, w = gridWords(c), ships = c.kind === 'ships', squares = s.gridSquares ?? 6, [open, setOpen] = useState<'' | 'words' | 'draw'>(''), first = sentenceAt(w, 0, 0), mine = s.gridMine ?? [];
  const free = w.pattern === 'own' || w.pattern === 'collocation', pattern = GRID_PATTERNS[w.pattern];
  const check = (label: string, on: boolean, set: (on: boolean) => void) => <label className="ca-switch"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>;
  return <>
    {onExample && <label className="ca-setting">Use a ready set<NSelect aria-label="Use a ready set" value="" onChange={(e) => { if (e.target.value) onExample(e.target.value); }}><option value="">Choose one</option>{GRID_SETS.filter((x) => !ships || x.words.pattern !== 'own').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</NSelect><small>The example replaces your headings. You can undo this.</small></label>}
    <label className="ca-setting">What learners say<NSelect aria-label="What learners say" value={w.pattern} onChange={(e) => update({ gridPattern: e.target.value as GridPattern, gridOwn: {} })}>{Object.entries(GRID_PATTERNS).map(([key, x]) => <option key={key} value={key}>{x.label}</option>)}</NSelect><small>{`Down the side: ${pattern.side.toLowerCase()}, like “${pattern.eg[0]}”. Along the top: ${pattern.top.toLowerCase()}, like “${pattern.eg[1]}”.`}</small></label>
    {w.pattern === 'verbs' && <label className="ca-setting">Tense<NSelect aria-label="Tense" value={w.tense} onChange={(e) => update({ gridTense: e.target.value as GridTense })}>{Object.entries(GRID_TENSES).map(([key, x]) => <option key={key} value={key}>{x}</option>)}</NSelect></label>}
    {!free && <label className="ca-setting">Kind of sentence<NSelect aria-label="Kind of sentence" value={w.form} onChange={(e) => update({ gridForm: e.target.value as keyof typeof FORMS })}>{Object.entries(FORMS).map(([key, x]) => <option key={key} value={key}>{x}</option>)}</NSelect>{ships && w.form === 'ask' && <small>The other side gives a short answer. “Yes, she does.” is a hit.</small>}</label>}
    {free && <label className="ca-setting">Words around the headings (optional)<input value={s.gridFrame ?? ''} maxLength={80} placeholder="Can you … , please?" onChange={(e) => update({ gridFrame: e.target.value })} /><small>Use … for the two headings together, or one … for each.</small></label>}
    {w.pattern === 'own' && check('Say the top heading first', w.topFirst, (on) => update({ gridTopFirst: on }))}
    <div className="gg-set-words">{first && <p>For example: “{first}”</p>}<button type="button" className="btn small-btn" disabled={!first} aria-haspopup="dialog" onClick={() => setOpen('words')}>See every sentence</button></div>
    {ships ? <>
      <label className="ca-setting">Size of the sea<NSelect aria-label="Size of the sea" value={String(squares)} onChange={(e) => { const n = Number(e.target.value) as 5 | 6 | 7 | 8; update({ gridSquares: n, gridShips: usualShips(n) }); }}>{[5, 6, 7, 8].map((n) => <option key={n} value={n}>{`${n} × ${n}`}</option>)}</NSelect>{squares > 6 && <small>On a phone, 5 × 5 and 6 × 6 are easier to use.</small>}</label>
      <label className="ca-setting">Ships each<NSelect aria-label="Ships each" value={String(s.gridShips ?? usualShips(squares))} onChange={(e) => update({ gridShips: Number(e.target.value) })}>{Array.from({ length: mostShips(squares) - 1 }, (_, i) => <option key={i} value={i + 2}>{i + 2}</option>)}</NSelect></label>
      {check('A hit gives another turn', s.gridAgain === true, (on) => update({ gridAgain: on }))}
      <label className="ca-setting">Turns each<NSelect aria-label="Turns each" value={String(s.gridTurns ?? 0)} onChange={(e) => update({ gridTurns: Number(e.target.value) })}>{[0, 5, 10, 15, 20].map((n) => <option key={n} value={n}>{n || 'No limit'}</option>)}</NSelect></label>
    </> : <>
      <label className="ca-setting">Pictures<NSelect aria-label="Pictures" value={String(s.gridLevel ?? 2)} onChange={(e) => update({ gridLevel: Number(e.target.value) as 1 | 2 | 3 })}><option value="1">Easy: numbers, letters and shapes</option><option value="2">Medium: things</option><option value="3">Hard: animals and bigger things</option></NSelect></label>
      <div className="gg-set-words">{mine.length > 0 && <ul className="gg-set-mine">{mine.map((p) => <li key={p.id}><Small line={p.line} /><span>{p.name}</span><button type="button" className="ne-btn" aria-label={`Remove “${p.name}”`} onClick={() => update({ gridMine: mine.filter((x) => x.id !== p.id) })}>Remove</button></li>)}</ul>}
        {mine.length === 1 && <small>Once you add two or more pictures, learners only get yours.</small>}
        <button type="button" className="btn small-btn" aria-haspopup="dialog" disabled={mine.length >= 12} onClick={() => setOpen('draw')}>Draw a picture</button></div>
      {check('Learners draw their own secret picture', s.gridDraw === true, (on) => update({ gridDraw: on }))}
      {check('One whole picture at a time, then swap', s.gridWhole === true, (on) => update({ gridWhole: on }))}
    </>}
    <label className="ca-setting">Time<NSelect aria-label="Time" value={String(s.gridMinutes ?? 0)} onChange={(e) => update({ gridMinutes: Number(e.target.value) })}>{[0, 5, 10, 15, 20].map((n) => <option key={n} value={n}>{n ? `${n} minutes` : 'No limit'}</option>)}</NSelect></label>
    <label className="ca-setting">Look<NSelect aria-label="Look" value={s.look ?? ''} onChange={(e) => update({ look: (e.target.value || undefined) as ActivitySettings['look'] })}><option value="">The same as the class</option>{MINI_LOOKS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</NSelect></label>
    {open === 'words' && <Sentences c={c} update={update} onClose={() => setOpen('')} />}
    {open === 'draw' && <DrawPicture c={c} onClose={() => setOpen('')} onDone={(p) => { update({ gridMine: [...mine, p] }); setOpen(''); }} />}
  </>;
}

/** On their own, learners play the computer: whether they can speak, and its voice. */
export function GridComputer({ config: c, update }: { config: ActivityConfig; update: Update }) {
  // What it says is fetched while the teacher sets the game up, so it is there when learners play.
  usePrepare(validateGrid(c).length ? [] : linesToSay(c.settings.sounds, gridSpoken(c), 1), { wait: WRITING });
  return <div className="gf-computer" role="group" aria-label="On their own">
    <p className="gfq-head">On their own, learners play the computer</p>
    <label className="ca-switch"><input type="checkbox" checked={c.settings.speaking !== false} onChange={(e) => update({ speaking: e.target.checked })} />Learners can speak to it</label>
    {c.settings.speaking !== false && <SpeakingNote />}
  </div>;
}

/** Every square's sentence. The teacher can write another, or say that the two headings don't go together. */
function Sentences({ c, update, onClose }: { c: ActivityConfig; update: Update; onClose: () => void }) {
  const w = gridWords(c), own = c.settings.gridOwn ?? {}, not = c.settings.gridNot ?? [];
  const put = (id: string, r: number, k: number, text: string) => { const next = { ...own }; if (!text.trim() || text.trim() === madeSentence(w, r, k)) delete next[id]; else next[id] = text; update({ gridOwn: next }); };
  return <Window title="Every sentence" kicker="What learners say for each square" size="xl" onClose={onClose} bodyClassName="gg-words-body" note="Change any sentence. Turn off a square when its words don’t go together." actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
    <table className="gg-words"><thead><tr><td />{w.top.map((x, k) => <th key={k} scope="col">{x}</th>)}</tr></thead>
      <tbody>{w.side.map((x, r) => <tr key={r}><th scope="row">{x}</th>{w.top.map((y, k) => { const id = cellId(r, k), off = not.includes(id), name = `${x}, ${y}`; return <td key={id} data-off={off || undefined}>
        {off ? <p>We don’t say that.</p> : <textarea rows={2} maxLength={160} aria-label={`The sentence for ${name}`} value={own[id] ?? madeSentence(w, r, k)} onChange={(e) => put(id, r, k, e.target.value)} onBlur={(e) => { if (!e.target.value.trim()) put(id, r, k, ''); }} />}
        <label><input type="checkbox" checked={!off} aria-label={`${name}: we say this`} onChange={(e) => update({ gridNot: e.target.checked ? not.filter((n) => n !== id) : [...not, id] })} />We say this</label>
      </td>; })}</tr>)}</tbody></table>
  </Window>;
}

const Small = ({ line }: { line: string }) => { const p = pointsOf(line), high = Math.max(1, ...p.map((x) => x[1])), wide = Math.max(1, ...p.map((x) => x[0])); return <svg viewBox={`-.5 -.5 ${wide + 1} ${high + 1}`} width="36" height="36" aria-hidden="true"><polyline points={p.map(([x, y]) => `${x},${high - y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={Math.max(wide, high) / 16} strokeLinejoin="round" strokeLinecap="round" /></svg>; };

/** A picture of the teacher's own, drawn by choosing its points one after another. */
function DrawPicture({ c, onDone, onClose }: { c: ActivityConfig; onDone: (p: { id: string; name: string; line: string }) => void; onClose: () => void }) {
  const w = gridWords(c), cols = Math.max(GRID.min, Math.min(GRID.top, w.top.length)), rows = Math.max(GRID.min, Math.min(GRID.side, w.side.length));
  const [points, setPoints] = useState<Point[]>([]), [name, setName] = useState(''), [at, setAt] = useState<Point>([0, 0]), [on, setOn] = useState(false), line = points.map((p) => p.join(',')).join(' ');
  const add = (p: Point) => { const last = points[points.length - 1]; if (points.length < SECRET.most && !(last && last[0] === p[0] && last[1] === p[1])) setPoints([...points, p]); };
  const near = (e: PointerEvent<SVGSVGElement>): Point => { const r = e.currentTarget.getBoundingClientRect(), k = Math.min(r.width / (cols + 0.6), r.height / (rows + 0.6)), x = (e.clientX - r.left - r.width / 2) / k + (cols - 1) / 2, y = (rows - 1) / 2 - (e.clientY - r.top - r.height / 2) / k; return [Math.max(0, Math.min(cols - 1, Math.round(x))), Math.max(0, Math.min(rows - 1, Math.round(y)))]; };
  const key = (e: KeyboardEvent) => { const go = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (go) { e.preventDefault(); setAt([Math.max(0, Math.min(cols - 1, at[0] + go[0])), Math.max(0, Math.min(rows - 1, at[1] + go[1]))]); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(at); } else if (e.key === 'Backspace') { e.preventDefault(); setPoints(points.slice(0, -1)); } };
  const y = (v: number) => rows - 1 - v, ready = points.length >= SECRET.points && !!name.trim() && !!fitted(line, cols, rows);
  return <Window title="Draw a picture" kicker="A secret picture of your own" size="md" onClose={onClose} bodyClassName="gg-draw-body" note={`${points.length} of ${SECRET.most} points`} actions={<><button type="button" className="btn" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>Undo</button><button type="button" className="btn primary" disabled={!ready} onClick={() => onDone({ id: Math.random().toString(36).slice(2, 10), name: name.trim(), line })}>Add this picture</button></>}>
    <p className="hint">{tapWords('Click the points in the order learners will say them. One line makes the whole picture.')}</p>
    <svg className="gg-draw" viewBox={`-.8 -.8 ${cols + 0.6} ${rows + 0.6}`} tabIndex={0} role="application" aria-label={`The grid. ${points.length} points so far. Use the arrow keys, and Enter to add a point.`} onFocus={() => setOn(true)} onBlur={() => setOn(false)} onKeyDown={key} onPointerDown={(e) => { const p = near(e); setAt(p); add(p); }}>
      {Array.from({ length: rows * cols }, (_, i) => <circle key={i} cx={i % cols} cy={Math.floor(i / cols)} r=".07" className="dot" />)}
      <polyline points={points.map(([a, b]) => `${a},${y(b)}`).join(' ')} />
      {points.map(([a, b], i) => <circle key={`p${i}`} cx={a} cy={y(b)} r={i === points.length - 1 ? 0.2 : 0.13} className="pin" />)}
      {on && <circle cx={at[0]} cy={y(at[1])} r=".34" className="here" />}
    </svg>
    <label className="ca-setting">What is it?<input value={name} maxLength={SECRET.name} placeholder="a boat" onChange={(e) => setName(e.target.value)} /><small>The other side has to guess what you write.</small></label>
  </Window>;
}
