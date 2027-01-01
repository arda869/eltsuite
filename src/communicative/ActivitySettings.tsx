import { useEffect, useState, type ReactNode } from 'react';
import { PCheck, PField, PHint, PSeg, PSelect } from '../editor/ElementPanel';
import { useLessonMode } from '../lib/lessonModeContext';
import { playsOnScreen } from '../lib/lessonMode';
import { pagesKey } from '../lib/shortcuts';
import { COUNTER_ACCEPT, COUNTER_LINKS, COUNTER_OCCUPIED, COUNTER_WIN, counterAccept, counterCols, counterCount, counterLinks, counterOccupied, counterTarget, counterWin, touchingLines } from './counters';
import { LineDrawer } from './CounterLines';
import { ACTIVITY_COLOURS, type ActivityConfig, type ActivityKind, type ActivitySettings } from './model';
import { DEFAULT_BUDGET } from './pairModel';
import { PASS_LINES, passLines } from './passWrite';
import { crosswordLetters, crosswordOf, livesOf, MAX_LIVES, MIN_LIVES, wordOf } from './gameModel';
import { LogicSettings } from './LogicPanel';
import { MazeSettings } from './MazePanel';
import { WordRows } from './WordRows';
import { SNAP_PENALTIES, snapCardCount, snapPenalty } from './snap';
import { TILE_GRIDS, tileGrid, tilePairsNeeded } from './tiles';
import { DOMINO_PLAYS, savedSettings, type wayOfSettings } from './way';
import { DOMINO_PLAY_NAME, DOMINO_PLAY_WHAT, TEAMS_LABEL } from './wayWords';

// Every setting of a whole activity, for its tab in the pane (ActivityPanel.tsx): `main` is what teachers change
// most, `more` is the rest, under one line. The board game (BoardPanel.tsx), Go fish and the grid games keep theirs.

type Props = {
  c: ActivityConfig;
  way: ReturnType<typeof wayOfSettings>;
  /** The settings as they are saved on the activity. */
  saved: Parameters<typeof savedSettings>[1];
  set: (patch: Partial<ActivitySettings>) => void;
  updateAttributes: (attrs: Record<string, unknown>) => void;
};

/** A number in a box. What is typed counts as soon as it is in range, and is put right when the box is left. */
export function PNumber({ label, value, min, max, set, unit, aria }: { label?: string; value: number; min: number; max: number; set: (n: number) => void; unit?: string; aria?: string }) {
  const [v, setV] = useState(String(value)), [typing, setTyping] = useState(false);
  useEffect(() => { if (!typing) setV(String(value)); }, [value, typing]);
  const take = (n: number) => { if (n !== value) set(n); };
  const box = <span className="ca-num"><input type="number" min={min} max={max} aria-label={aria ?? label} value={v} onFocus={() => setTyping(true)}
    onChange={e => { setV(e.target.value); const n = Number(e.target.value); if (e.target.value && Number.isInteger(n) && n >= min && n <= max) take(n); }}
    onBlur={() => { setTyping(false); const n = v.trim() && Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : value; setV(String(n)); take(n); }}
    onKeyDown={e => { if (!pagesKey(e)) e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />{unit && <span>{unit}</span>}</span>;
  return label ? <label className="el-field"><span className="el-label">{label}</span>{box}</label> : box;
}

function Colours({ c, set }: Pick<Props, 'c' | 'set'>) {
  return <div className="el-field"><span className="el-label">Colours</span><span className="ca-swatches" role="radiogroup" aria-label="Colours">{ACTIVITY_COLOURS.map(o => <button key={o.v} type="button" role="radio" aria-checked={(c.settings.colours ?? 'class') === o.v} aria-label={o.label} title={o.label} className={`ca-swatch ca-pal-${o.v} ${(c.settings.colours ?? 'class') === o.v ? 'on' : ''}`} onClick={() => set({ colours: o.v })} />)}</span></div>;
}

/** What More settings holds, said on its line. */
const MORE: Partial<Record<ActivityKind, string>> = {
  bingo: 'Colours, printed cards', memory: 'Colours, turns', taboo: 'Colours, turns', ranking: 'Colours, useful language', cue: 'Colours, useful language', findSomeone: 'Colours, useful language',
  opinion: 'Colours, pins, names', sealedBids: 'Colours, teams, printing', backToBoard: 'Colours, teams', counters: 'Colours, lines, rules',
};
export const moreLine = (kind: ActivityKind, online = true) => (kind === 'bingo' && !online ? 'Colours' : MORE[kind] ?? 'Colours');
/** In a lesson on paper the number of cards is the first thing a bingo needs; on a screen it is seldom changed. */
const bingoCards = (s: ActivityConfig['settings'], set: Props['set']) => <PNumber label="Number of printed cards" value={s.printCards ?? 12} min={1} max={100} set={printCards => set({ printCards })} />;

export function ActivitySettingsMain({ c, way, saved, set, updateAttributes }: Props): ReactNode {
  const s = c.settings, online = playsOnScreen(useLessonMode() ?? 'online');
  switch (c.kind) {
    case 'memory': return <>
      <PSelect label="Card layout" value={s.memoryLayout ?? 'single'} options={[['single', 'One grid'], ['two', 'Two groups']] as const} set={memoryLayout => set({ memoryLayout })} />
      <PHint>In two groups, turn over one card from each group.</PHint></>;
    case 'dominoes': { const who = way === 'own' ? 'own' : 'groups', play = s.dominoPlay ?? 'chain'; return <>
      <PSelect label="How to play" value={play} options={DOMINO_PLAYS[way].map(p => [p, DOMINO_PLAY_NAME[who][p]] as const)} set={dominoPlay => set({ dominoPlay })} />
      <PHint>{DOMINO_PLAY_WHAT[who][play]}</PHint></>; }
    case 'bingo': return <>
      {!online && bingoCards(s, set)}
      <PSelect label="Card size" value={s.gridSize ?? 4} options={([3, 4, 5] as const).map(n => [n, `${n} × ${n}`] as const)} set={gridSize => set({ gridSize, freeCentre: false })} />
      <PSelect label="Win rule" value={s.winRule ?? 'line'} options={[['line', 'One line'], ['twoLines', 'Two lines'], ['full', 'Full card']] as const} set={winRule => set({ winRule })} />
      <PSelect label="Calls visible to learners" value={s.learnerCalls ?? (s.showCalls ? 'current' : 'none')} options={[['none', 'Hide calls'], ['current', 'Current call only'], ['list', 'Calls so far only']] as const} set={learnerCalls => set({ learnerCalls })} />
      <PCheck on={!!s.freeCentre} set={freeCentre => set({ freeCentre })}>Free centre square</PCheck></>;
    case 'taboo': return <>
      <PNumber label="Seconds per turn" value={s.seconds ?? 60} min={15} max={180} set={seconds => set({ seconds })} />
      <PCheck on={s.scoring !== false} set={scoring => set({ scoring })}>Keep score</PCheck></>;
    case 'findSomeone': return <>
      <PSelect label="Layout" value={s.layout === 'grid' ? 'grid' : 'list'} options={[['list', 'List'], ['grid', 'Grid']] as const} set={layout => set({ layout })} />
      <PCheck on={!!s.nameOnce} set={nameOnce => set({ nameOnce })}>Use each name once</PCheck>
      <PCheck on={!!s.showFollowUp} set={showFollowUp => set({ showFollowUp })}>Ask for one extra detail</PCheck></>;
    case 'strips': case 'ranking': return <>
      <PSelect label="Order and rank" value={c.kind} options={[['strips', 'Right order'], ['ranking', 'Group ranking']] as const} set={kind => updateAttributes({ kind, settings: savedSettings({ ...s, noCorrectAnswer: kind === 'ranking', layout: 'list' }, saved) })} />
      {c.kind === 'ranking' && <PSelect label="Layout" value={s.layout === 'diamond' ? 'diamond' : 'list'} options={[['list', 'Ranked list'], ['diamond', 'Diamond 9']] as const} set={layout => set({ layout })} />}</>;
    case 'opinion': return <>
      <div className="el-two"><PField label="Left label" value={s.lowLabel ?? ''} placeholder="Strongly disagree" set={lowLabel => set({ lowLabel })} /><PField label="Right label" value={s.highLabel ?? ''} placeholder="Strongly agree" set={highLabel => set({ highLabel })} /></div>
      <PCheck on={!!s.askReason} set={askReason => set({ askReason })}>Ask for a reason</PCheck></>;
    case 'speaking': { const total = s.seconds ?? 60, up = s.timerDirection === 'up'; return <>
      <PSeg label="Counts" value={up ? 'up' : 'down'} options={[['down', 'Down'], ['up', 'Up']] as const} set={timerDirection => set({ timerDirection })} />
      {!up && <div className="el-field" role="group" aria-label="Count down from"><span className="el-label" aria-hidden="true">Count down from</span><span className="el-two"><PNumber aria="Minutes" unit="min" value={Math.floor(total / 60)} min={0} max={60} set={m => set({ seconds: m * 60 + total % 60 })} /><PNumber aria="Seconds" unit="sec" value={total % 60} min={0} max={59} set={n => set({ seconds: Math.floor(total / 60) * 60 + n })} /></span></div>}
      <PSeg label="Timer size" value={s.timerSize ?? 'large'} options={[['large', 'Large'], ['inline', 'One line']] as const} set={timerSize => set({ timerSize })} /></>; }
    case 'backToBoard': return <>
      <PSelect label="Change the guesser" value={s.guesserChange ?? 'each'} options={[['each', 'After each word guessed'], ['teacher', 'Only when I choose']] as const} set={guesserChange => set({ guesserChange })} />
      <PHint>{s.teamScoring ? 'The turn goes to each team in order.' : 'The turn goes round the class.'} If you skip a word, the guesser stays the same.</PHint></>;
    case 'sealedBids': return <>
      <PNumber label="Points for each team" value={s.budget ?? DEFAULT_BUDGET} min={1} max={100000} set={budget => set({ budget })} />
      <PHint>Every team starts with these points and uses them to bid for sentences.</PHint></>;
    case 'snap': { const n = snapCardCount(c); return <>
      <PField label="Learners decide" value={s.snapQuestion ?? ''} placeholder="Do they match?" set={v => set({ snapQuestion: v.slice(0, 60) })} />
      <PHint>For example: Same meaning? Same sound? A verb and its past?</PHint>
      <PSelect label="A wrong Snap" value={snapPenalty(c)} options={SNAP_PENALTIES.map(p => [p.v, p.label] as const)} set={v => set({ snapPenalty: v })} />
      <PHint>{n} {n === 1 ? 'card' : 'cards'} in the deck.</PHint></>; }
    case 'counters': { const win = counterWin(c); return <>
      <PSeg label="Counters each" value={String(counterCount(c)) as '1' | '2' | '3'} options={[['1', 'One'], ['2', 'Two'], ['3', 'Three']] as const} set={n => set({ counterCount: Number(n) as 1 | 2 | 3 })} />
      <PSelect label="Spaces in a row" value={counterCols(c)} options={[2, 3, 4, 5, 6].map(n => [n, String(n)] as const)} set={n => set({ counterCols: n })} />
      <PSelect label="To win" value={win} options={COUNTER_WIN.map(o => [o.v, o.label] as const)} set={v => set({ counterWin: v })} />
      {win === 'points' && <PNumber label="Accepted moves to win" value={counterTarget(c)} min={2} max={50} set={n => set({ counterPoints: n })} />}</>; }
    case 'tiles': { const { rows, cols } = tileGrid(c), need = tilePairsNeeded(rows, cols), usual = TILE_GRIDS.some(([r, k]) => r === rows && k === cols); return <>
      <PSelect label="Tiles" value={`${rows}x${cols}`} options={[...TILE_GRIDS, ...(usual ? [] : [[rows, cols] as const])].map(([r, k]) => [`${r}x${k}`, `${r} × ${k}, ${tilePairsNeeded(r, k)} pairs`] as const)} set={v => { const [r, k] = v.split('x').map(Number) as [2 | 3 | 4, 2 | 3 | 4]; set({ tileRows: r, tileCols: k }); }} />
      <PHint>Each pair goes on two touching edges. The outside edges stay blank.{c.items.length === need ? '' : ` This grid needs ${need} pairs. You have ${c.items.length}.`}</PHint></>; }
    case 'passWrite': return <>
      <PNumber label="Lines in each story" value={passLines(c)} min={PASS_LINES.min} max={PASS_LINES.max} set={n => set({ passLines: n })} />
      <PHint>Each learner writes one line, then passes the story to the next learner. They only see the last line until you show the stories.</PHint></>;
    case 'formFill': return <>
      <PField label="Form title" value={s.formTitle ?? ''} placeholder="For example: Job application" set={formTitle => set({ formTitle })} />
      <PSeg label="Columns" value={s.formColumns === 2 ? '2' : '1'} options={[['1', 'One'], ['2', 'Two']] as const} set={n => set({ formColumns: Number(n) as 1 | 2 })} /></>;
    case 'languageMaze': return <MazeSettings c={c} set={set} />;
    case 'logicGrid': return <LogicSettings c={c} set={set} />;
    case 'pairedCrossword': { const { slots } = crosswordOf(c.items); if (!slots.length) return null; const across = slots.filter(x => x.dir === 'across').length, down = slots.length - across, out = c.items.filter(i => crosswordLetters(wordOf(i)).length > 1 && !slots.some(x => x.item === i.id)).length; return <>
      <PHint>Learner A explains the {across === 1 ? 'one word' : `${across} words`} across, and learner B the {down === 1 ? 'one word' : `${down} words`} down. Words that share a letter cross.</PHint>
      {out > 0 && c.items.length > 1 && <PHint>{out === 1 ? 'One word doesn’t cross any other, so it’s left out.' : `${out} words don’t cross any others, so they’re left out.`}</PHint>}</>; }
    // Two kinds from older lessons: no longer offered, still edited like the others.
    case 'hangman': return <>
      <PNumber label="Wrong guesses allowed" value={livesOf(c)} min={MIN_LIVES} max={MAX_LIVES} set={lives => set({ lives })} />
      <PHint>Each wrong letter adds a line to the drawing.</PHint></>;
    case 'caseConference': return <>
      <PField label="The question for each group" area rows={2} value={s.caseQuestion ?? ''} placeholder="For example: Who should get the job?" set={v => set({ caseQuestion: v.replace(/\s*\n\s*/g, ' ').slice(0, 300) })} />
      <WordRows label="Decisions to choose from (optional)" add="Add a decision" name="decision" placeholder="For example: Hire Maya" words={s.caseOptions ?? []} set={caseOptions => set({ caseOptions })} />
      <PHint>If you leave this empty, each group writes its own decisions.</PHint></>;
    case 'findPartner': return online ? <p className="ca-pair-online" role="note"><b>This may not work well online.</b> Learners need to walk around and talk to find their partner. It works best in a classroom.</p> : null;
  }
  return null;
}

/** Counters on a board: which spaces are joined, and what happens when a counter gets there. */
function CounterRules({ c, set }: Pick<Props, 'c' | 'set'>) {
  const links = counterLinks(c);
  return <>
    <PSelect label="Linked spaces" value={links} options={COUNTER_LINKS.map(o => [o.v, o.label] as const)} set={v => set({ counterLinks: v, ...(v === 'own' && !c.settings.counterLines?.length ? { counterLines: touchingLines(c) } : {}) })} />
    {links === 'own' ? <LineDrawer config={c} update={set} /> : <PHint>A counter moves along one line at a time.</PHint>}
    <PSelect label="A space with a counter on it" value={counterOccupied(c)} options={COUNTER_OCCUPIED.map(o => [o.v, o.label] as const)} set={v => set({ counterOccupied: v })} />
    <PSelect label="Who accepts a move" value={counterAccept(c)} options={COUNTER_ACCEPT.map(o => [o.v, o.label] as const)} set={v => set({ counterAccept: v })} />
    <PHint>The counter only moves when the move is accepted. You can always accept it, or say not yet, for a group.</PHint></>;
}

export function ActivitySettingsMore({ c, way, set }: Props): ReactNode {
  const s = c.settings, online = playsOnScreen(useLessonMode() ?? 'online');
  return <>
    {c.kind === 'opinion' && <>
      <PSelect label="Learners see other pins" value={s.pinsVisible ?? 'reveal'} options={[['reveal', 'When you reveal them'], ['after', 'After they save their own pin'], ['always', 'All the time']] as const} set={pinsVisible => set({ pinsVisible })} />
      <PSelect label="After saving, learners can" value={s.pinMove === false ? 'no' : 'yes'} options={[['yes', 'Move their pin'], ['no', 'Not move their pin']] as const} set={v => set({ pinMove: v === 'yes' })} />
      <PCheck on={s.showNames !== false} set={showNames => set({ showNames })}>Show names after revealing</PCheck></>}
    {['memory', 'taboo'].includes(c.kind) && <PSelect label="Turn order" value={s.turnOrder ?? 'fixed'} options={[['fixed', 'Set order'], ['random', 'Random']] as const} set={turnOrder => set({ turnOrder })} />}
    {(['memory', 'taboo'].includes(c.kind) && way === 'class' || ['sealedBids', 'backToBoard'].includes(c.kind)) && <PCheck on={!!s.teamScoring} set={teamScoring => set({ teamScoring })}>{TEAMS_LABEL}</PCheck>}
    {c.kind === 'sealedBids' && <><PNumber label="Budget sheets to print" value={s.printCards ?? 4} min={1} max={40} set={printCards => set({ printCards })} /><PHint>One for each team.</PHint></>}
    {c.kind === 'counters' && <CounterRules c={c} set={set} />}
    {c.kind === 'bingo' && <>{online && bingoCards(s, set)}
      <PCheck on={!!s.randomColours} set={randomColours => set({ randomColours })}>Each card in its own colour</PCheck></>}
    {['ranking', 'cue', 'findSomeone'].includes(c.kind) && <PField label="Useful language (optional)" area value={s.useful ?? ''} set={useful => set({ useful })} />}
    <Colours c={c} set={set} />
  </>;
}
