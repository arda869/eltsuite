import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ACTIVITY_LABELS, hasActivityKey, type ActivityConfig } from './model';
import { currentPerson, type ActivityState } from './state';
import { fishMover } from './goFish';
import { moverOf, speakerOf } from './gridgame/game';
import { activityResult, teamProgress, type ActivityResult } from './results';
import { PlayerPiece, playerColours, useCalled } from './players';
import './livePane.css';

// The teacher's side of a running activity, in the live teaching pane: the activity's name and its
// commands, one line of progress, and the learners as a list that reads like a race. Pressing a
// learner opens what they have done under their row. The task frame keeps only the activity.

export type PaneCommand = { label: string; onClick: () => void; disabled?: boolean; note?: string };
export type PaneGroup = { id: string; name: string; people: { id: string; name: string; learnerId?: string }[]; progress: number; done: boolean };
export type PaneExtras = {
  /** The one next step for this activity, when it has one (“Compare versions”, “Play again”). */
  next?: PaneCommand;
  /** What else the teacher does in this step, under it: “Skip”, “Show the answers”. */
  more?: PaneCommand[];
  /** Everything else, by section, in the ••• menu. */
  menu?: { title?: string; items: PaneCommand[] }[];
  /** Something the teacher should see first: an error, a screen being shown, groups that changed. */
  notices?: ReactNode;
  groups?: PaneGroup[]; groupId?: string; onGroup?: (id: string) => void;
  /** What goes under an open learner's answers: “Show this screen to the class”. */
  detail?: (personId: string) => ReactNode;
  /** After the list: learners without a place, what the groups decided. */
  after?: ReactNode;
  /** The first thing in the pane: “Play in teams”. */
  top?: ReactNode;
};

const DOTS = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="19" cy="12" r="1.8" fill="currentColor" /></svg>;
const DIE = <svg className="lr-now" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M9 9h.01M15 15h.01M12 12h.01" strokeWidth="3" /></svg>;
const PLAY = <svg className="lr-now" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>;
const TURN_KINDS = ['board', 'memory', 'taboo', 'snap', 'counters'];
const stateWord = (s: ActivityState) => (s.phase === 'ready' ? 'Ready' : s.phase === 'running' ? 'Running' : s.phase === 'revealed' ? 'Comparing' : 'Ended');

/** The ••• menu of a running activity: Reset, End and the commands for groups. */
function PaneMenu({ sections }: { sections: NonNullable<PaneExtras['menu']> }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const view = box.current?.ownerDocument.defaultView ?? window;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector<HTMLElement>('.lr-more')?.focus(); } };
    view.addEventListener('pointerdown', away); view.addEventListener('keydown', key);
    return () => { view.removeEventListener('pointerdown', away); view.removeEventListener('keydown', key); };
  }, [open]);
  const shown = sections.filter(x => x.items.length);
  if (!shown.length) return null;
  return <div className="lr-menu-box" ref={box}>
    <button type="button" className="lr-more" aria-haspopup="menu" aria-expanded={open} aria-label="Activity commands" title="Activity commands" onClick={() => setOpen(v => !v)}>{DOTS}</button>
    {open && <div className="lr-menu" role="menu" aria-label="Activity commands">{shown.map((section, n) => <div key={n} role="group" aria-label={section.title}>
      {section.title && <span className="lr-menu-title">{section.title}</span>}
      {section.items.map(item => <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => { setOpen(false); item.onClick(); }}>{item.label}{item.note && <small>{item.note}</small>}</button>)}
    </div>)}</div>}
  </div>;
}

const gridTurn = (g: NonNullable<ActivityState['grid']>) => { const side = moverOf(g); return side ? speakerOf(g, side) : undefined; };

export function ProgressPanel({ config: c, state: s, selected, onSelect, extras = {}, plays = false }: { /** The teacher is one of the players: the pane has their commands, and nothing the other player hasn't shown. */ plays?: boolean; config: ActivityConfig; state: ActivityState; selected: string; onSelect: (id: string) => void; extras?: PaneExtras }) {
  const [open, setOpen] = useState('');
  const colours = playerColours(s.people), called = useCalled(s.people);
  // In Go fish the one to move can be a whole team, or a computer player who is in nobody’s row.
  const turn = s.phase !== 'running' ? undefined : c.kind === 'goFish' ? fishMover(s.fish)?.who[0] : s.grid ? gridTurn(s.grid) : c.settings.playTeams && c.kind === 'backToBoard' ? s.board?.done ? undefined : s.board?.guesser : TURN_KINDS.includes(c.kind) || c.settings.playTeams ? currentPerson(s)?.id : undefined;
  const people = s.people.filter(p => !p.teacher).map((p, n) => ({ ...p, n, result: activityResult(c, s, p.id) }));
  // Teams: how far each one is by the score of this game, never by what a learner did on their own.
  const teams = !!c.settings.playTeams, race = Object.fromEntries(teams ? s.people.map(p => [p.id, teamProgress(c, s, p.id)]) : []);
  const share = (p: { id: string; result: ActivityResult }) => race[p.id]?.share ?? Math.max(0, Math.min(1, p.result.total ? p.result.done / p.result.total : 0));
  // A race: whoever is furthest is first. People level with each other keep the order they play in.
  const ranked = [...people].sort((a, b) => share(b) - share(a) || a.n - b.n);
  const count = (k: ActivityResult['status']) => people.filter(p => p.result.status === k).length;
  const finished = count('finished'), waiting = teams ? 0 : count('notStarted'), playing = people.length - finished - waiting;
  const parts = [playing || (!finished && !waiting) ? `${playing} playing` : '', finished ? `${finished} finished` : '', waiting && (playing || finished) ? `${waiting} not started` : waiting ? `${waiting} not started yet` : ''].filter(Boolean);
  const overall = teams && finished === people.length ? 1 : people.length ? people.reduce((sum, p) => sum + share(p), 0) / people.length : 0;
  const value = (id: string, r: ActivityResult) => (race[id] ? race[id].value : c.kind === 'board' ? String(r.done + 1) : r.total > 1 ? `${r.done}/${r.total}` : r.status === 'finished' ? 'Done' : '');
  const press = (id: string) => { onSelect(id); setOpen(open === id ? '' : id); };
  return <section className="lr ca-live-progress" aria-label={teams ? 'Team progress' : 'Learner progress'}>
    {extras.top}
    <header className="lr-head">
      <i className={`lr-dot ${s.phase === 'running' ? 'live' : ''}`} aria-hidden="true" />
      <h3>{ACTIVITY_LABELS[c.kind]}<span className="sr-only">: {stateWord(s)}</span></h3>
      {s.phase !== 'running' && <span className="lr-state">{stateWord(s)}</span>}
      {extras.menu && <PaneMenu sections={extras.menu} />}
    </header>
    {extras.notices}
    {extras.next && <button type="button" className="btn primary lr-next" disabled={extras.next.disabled} onClick={extras.next.onClick}>{extras.next.label}</button>}
    {!!extras.more?.length && <div className="lr-more-now">{extras.more.map(m => <button key={m.label} type="button" className="btn" disabled={m.disabled} title={m.note} onClick={m.onClick}>{m.label}</button>)}</div>}
    {!plays && <div className="lr-line"><span>{parts.join(' · ')}</span><span className="lr-meter" role="progressbar" aria-label="The group’s progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overall * 100)}><i style={{ width: `${overall * 100}%` }} /></span></div>}
    {extras.groups && extras.groups.length > 1 && <ul className="lr-groups" aria-label="Groups">{extras.groups.map(g => <li key={g.id}>
      <button type="button" className={g.id === extras.groupId ? 'on' : ''} aria-pressed={g.id === extras.groupId} onClick={() => extras.onGroup?.(g.id)} title={`Show ${g.name}’s game`}>
        <b>{g.name}</b><span className="lr-faces">{g.people.slice(0, 4).map(p => <PlayerPiece key={p.id} player={p} colour={playerColours(g.people)[p.id]} size={20} />)}{g.people.length > 4 && <small>+{g.people.length - 4}</small>}</span>
        <span className="lr-bar" aria-hidden="true"><i style={{ width: `${g.progress}%` }} /></span>{g.done && <span className="sr-only">Finished</span>}
      </button></li>)}</ul>}
    {plays ? null : people.length === 0 ? <p className="hint lr-none">No learners yet. They’ll appear here when they join the activity.</p> :
    <ol className="lr-list" aria-label={teams ? 'Teams' : 'Learners'}>{ranked.map(p => {
      const isOpen = open === p.id, now = p.id === turn;
      return <li key={p.id} className={`${now ? 'now' : ''} ${isOpen ? 'open' : ''} st-${p.result.status}`}>
        <button type="button" className={'lr-row' + (p.id === selected ? ' selected' : '')} aria-expanded={isOpen} onClick={() => press(p.id)} title={p.name}>
          <PlayerPiece player={p} colour={colours[p.id]} size={28} />
          <b>{called.player(p)}</b>
          {now && <span className="lr-now-mark" title="Playing now">{c.kind === 'board' ? DIE : PLAY}<span className="sr-only">Playing now</span></span>}
          {p.result.correct !== null && <span className={`lr-mark ${p.result.correct ? 'correct' : 'wrong'}`}>{p.result.correct ? '✓' : 'Review'}</span>}
          <span className="lr-value">{c.kind === 'board' && <span className="sr-only">Square </span>}{value(p.id, p.result)}</span>
          <span className="lr-bar" aria-hidden="true"><i style={{ width: `${share(p) * 100}%`, background: `var(--pp-${(colours[p.id] ?? 0) + 1})` }} /></span>
        </button>
        {isOpen && <div className="lr-detail" role="region" aria-label={teams ? p.name : `${p.name}’s response`}>
          <small className="lr-detail-state">{p.result.status === 'finished' ? 'Finished' : p.result.status === 'playing' ? 'Playing' : 'Not started'}{teams || hasActivityKey(c) ? '' : ' · no right or wrong answer'}</small>
          {p.result.details.length ? <dl>{p.result.details.map((d, n) => <div key={n} className={d.correct === true ? 'correct' : d.correct === false ? 'wrong' : ''}><dt>{d.label}</dt><dd>{d.value}{d.correct !== undefined && <span className="sr-only">{d.correct ? ' Correct' : ' Check this answer'}</span>}</dd></div>)}</dl> : <p className="hint">{teams ? 'Nothing yet. This team’s answers will appear here when it plays.' : 'No answers yet. They’ll appear here when this learner plays.'}</p>}
          {extras.detail?.(p.id)}
        </div>}
      </li>;
    })}</ol>}
    {extras.after}
  </section>;
}
