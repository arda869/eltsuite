import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { useRef, useState } from 'react';
import { ActivityStage } from '../src/communicative/ActivityStage';
import { newCommunicativeActivity } from '../src/communicative/newActivity';
import { configFromNode, type ActivityConfig, type ActivityKind, type Participant } from '../src/communicative/model';
import { configForLearner, currentPerson, initialActivity, nextRoller, stateForLearner, transition, withRoll, type ActivityAction, type ActivityState } from '../src/communicative/state';
import { fishMover } from '../src/communicative/goFish';
import { moverOf } from '../src/communicative/gridgame/game';
import { MiniStyle } from '../src/minigames/together';
import { PackQuestion } from '../src/components/PackRender';
import { PickStage } from '../src/components/PickStage';
import { splitPack, type PackKind } from '../src/lib/pack';
import type { PickState } from '../src/lib/questions';

// Any game of a lesson on a page of its own, begun, with the example it is added with (test/games-by-keyboard.mjs).
// ?kind=board or a list with commas (each on the page at once) &people=2 &me=turn (whoever's turn it is), teacher, or p0, p1…
// &set={"mode":"individual"} (its settings) &look=simple &plain=1. window.game: the last one's state and settings.
const q = new URLSearchParams(location.search), NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lee', 'Ken Ho'];
const PACKS: Record<string, unknown> = {
  crossword: { words: [{ word: 'train', clue: 'It runs on rails.' }, { word: 'rain', clue: 'Water from the sky.' }] },
  wordsearch: { words: [{ word: 'apple', clue: 'A fruit' }, { word: 'bread', clue: 'From a baker' }] },
  snake: { words: [{ word: 'apple', clue: 'A fruit' }, { word: 'bread', clue: 'From a baker' }], decoys: '' },
};
function Pack({ kind }: { kind: PackKind }) {
  const { pub, key } = splitPack(kind, PACKS[kind] as never, kind), [v, set] = useState<unknown>(null);
  Object.assign(window, { game: { key, v, pub } });
  return <section className="ca" aria-label={kind}><PackQuestion id={kind} kind={kind} data={pub} value={v} onChange={set} num={() => null} /></section>;
}
function Pick({ mode }: { mode: 'cards' | 'wheel' | 'boxes' }) {
  const [s, set] = useState<PickState>({ h: [], b: [] }), titles = ['Food', 'Sport', 'Family', 'Work'];
  Object.assign(window, { game: { s } });
  return <PickStage mode={mode} repeat={false} titles={titles} state={s} canDraw onDraw={set} onReset={() => set({ h: [], b: [] })} resetAnytime renderCard={(i) => <p>Talk about {titles[i].toLowerCase()}.</p>} />;
}
/** Whose go it is, so that one page plays every seat. */
const turnOf = (c: ActivityConfig, s: ActivityState) => s.fish ? fishMover(s.fish)?.id ?? 'p0' : s.grid ? (() => { const g = s.grid!, side = g.step === 'place' ? (g.ships ? !g.ships.ready.a : !g.secret!.pictures.a) ? 'a' : 'b' : moverOf(g); return side ? g.sides[side].who[0] : 'p0'; })() : (c.kind === 'board' ? nextRoller(c, s) : currentPerson(s)?.id) ?? 'p0';
// What the examples leave to the teacher: a picture to look at, and a maze.
const PICTURE = { src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#dbe7f3"/><circle cx="240" cy="150" r="40" fill="#c0392b"/></svg>'), alt: 'A room' };
const FILLED: Partial<Record<ActivityKind, (c: ActivityConfig) => ActivityConfig>> = {
  spot: (c) => ({ ...c, items: ['A', 'B'].map((title) => ({ id: title, title, content: [], picture: PICTURE })), settings: { ...c.settings, versions: [{ name: 'A', picture: PICTURE }, { name: 'B', picture: PICTURE }], differences: [{ id: 'd', x: 60, y: 50, radius: 8, label: 'The lamp' }] } }) as ActivityConfig,
  languageMaze: (c) => { const items = ['go', 'went', 'see', 'saw', 'eat', 'ate'].map((title, i) => ({ id: 'i' + i, title, content: [] })); return { ...c, items, settings: { ...c.settings, mazeCols: 3, mazePath: ['i0', 'i1', 'i4', 'i5'], mazeStart: 'i0', mazeFinish: 'i5' } } as ActivityConfig; },
};
function Game({ kind }: { kind: ActivityKind }) {
  const made = useRef<ActivityConfig | null>(null), people: Participant[] = NAMES.slice(0, Number(q.get('people') ?? 2)).map((name, i) => ({ id: 'p' + i, name }));
  if (!made.current) { const n = newCommunicativeActivity(kind), set = JSON.parse(q.get('set') ?? '{}'); made.current = configFromNode({ ...n, attrs: { ...n.attrs, settings: { ...n.attrs!.settings, ...set } } }); made.current = FILLED[kind]?.(made.current) ?? made.current; }
  const c = made.current, [error, setError] = useState('');
  const [s, setS] = useState<ActivityState>(() => { const s0 = initialActivity(c, people); return transition(c, s0, { type: 'start' }, { id: 't', teacher: true }, Date.now()); });
  const me = q.get('me') ?? 'turn', who = me === 'turn' ? turnOf(c, s) : me, teacher = me === 'teacher';
  const act = (a: ActivityAction, by: string) => setS((was) => {
    try { setError(''); const a2 = a.type === 'call' && !a.itemId ? { ...a, itemId: c.items.find((i) => !was.called.includes(i.id))?.id ?? '' } : withRoll(c, a, (n) => Math.floor(Math.random() * n)); return transition(c, was, a2, { id: by, teacher: by === 'teacher' }, Date.now()); }
    catch (e) { setError((e as Error).message); return was; }
  });
  Object.assign(window, { game: { c, s, who, act } });
  return <ActivityStage config={teacher ? c : configForLearner(c, s, who)} state={teacher ? s : stateForLearner(c, s, who)} selfId={teacher ? 'teacher' : who} teacher={teacher} send={(a) => act(a, teacher ? 'teacher' : who)} error={error} progressHere />;
}
function Page() {
  return <MiniStyle.Provider value={(q.get('look') as 'simple') ?? 'simple'}><button type="button">Before</button><div style={{ maxWidth: 1000, margin: '24px auto', padding: 12 }}>
    {(q.get('kind') ?? 'board').split(',').map((k, n) => <div key={n} data-game-no={n} style={{ marginBottom: 24 }}>{k in PACKS ? <Pack kind={k as PackKind} /> : k.startsWith('pick-') ? <Pick mode={k.slice(5) as 'cards'} /> : <Game kind={k as ActivityKind} />}</div>)}
  </div><input aria-label="Something else on the page" /></MiniStyle.Provider>;
}
createRoot(document.getElementById('root')!).render(<Page />);
