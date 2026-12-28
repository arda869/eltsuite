import { useEffect, useRef, useState, type ReactNode, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { UiIcon } from '../components/UiIcon';
import { WinCloseIcon } from '../components/Window';
import { PlayerPiece, usePhone } from './players';
import { addTeam, letterOf, TEAM_COLOURS, TEAM_COUNT, teamPlayer, type PlayTeam } from './playTeams';
import { useActivitySideShown, useActivitySideSlot } from './sideSlot';

// “Play in teams” in the right-hand pane while teaching (playTeams.ts): the switch, the teams and their names. Before
// the start it is all there is in the activity's part of the pane; while playing, the switch stands above the teams' progress.

/** `back`: set when the switch was pressed, so the keyboard stays on it when the pane changes round it. */
export function TeamsSwitch({ on, set, back }: { on: boolean; set: (on: boolean) => void; back: MutableRefObject<boolean> }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (back.current) { back.current = false; box.current?.focus({ preventScroll: true }); } }, [back]);
  return <label className="switch-row lr-switch"><span>Play in teams</span><input ref={box} type="checkbox" role="switch" checked={on} onChange={e => { back.current = document.activeElement === box.current; set(e.target.checked); }} /></label>;
}

/** A team's name: saved when the box is left, or with Enter. */
export function TeamName({ team, set }: { team: PlayTeam; set: (name: string) => void }) {
  const [name, setName] = useState(team.name);
  useEffect(() => setName(team.name), [team.name]);
  const save = () => { if (name.trim() === team.name) setName(team.name); else set(name.trim() || `Team ${letterOf(team)}`); };
  return <input className="lr-team-name" value={name} maxLength={TEAM_COUNT.name} aria-label={`Name of Team ${letterOf(team)}`} autoComplete="off" onChange={e => setName(e.target.value)} onBlur={save}
    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') setName(team.name); }} />;
}

export function AddTeam({ teams, set, disabled }: { teams: PlayTeam[]; set: (teams: PlayTeam[]) => void; disabled?: boolean }) {
  return teams.length < TEAM_COUNT.max ? <button type="button" className="btn small-btn lr-team-add" disabled={disabled} onClick={() => set(addTeam(teams))}><UiIcon name="plus" size={14} />Add a team</button> : null;
}

/** The teams before the start: their names, one more, one less (never fewer than two). */
export function TeamsList({ teams, set }: { teams: PlayTeam[]; set: (teams: PlayTeam[]) => void }) {
  return <>
    <ul className="lr-teams" aria-label="Teams">{teams.map(t => <li key={t.id}>
      <PlayerPiece player={teamPlayer(t)} colour={TEAM_COLOURS[letterOf(t)]} size={28} />
      <TeamName team={t} set={name => set(teams.map(x => (x.id === t.id ? { ...x, name } : x)))} />
      {teams.length > TEAM_COUNT.min && <button type="button" className="icon-btn" aria-label={`Take out ${t.name}`} data-tip={`Take out ${t.name}`} onClick={() => set(teams.filter(x => x.id !== t.id))}><WinCloseIcon /></button>}
    </li>)}</ul>
    <AddTeam teams={teams} set={set} />
  </>;
}

/** Before the start there is no activity to fill the pane, so this does. With no pane on the screen it stands under the activity's box. */
export function StartPane({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), slot = useActivitySideSlot(root), open = useActivitySideShown(), phone = usePhone();
  // On a phone the pane is behind “Your class”: while it is closed, the teams are where the teacher starts the game.
  const side = phone && !open ? null : slot;
  const body = <section className="lr" aria-label="Teams">{children}</section>;
  return <div ref={root} className={side ? undefined : 'lr-here'}>{side ? createPortal(body, side) : body}</div>;
}
