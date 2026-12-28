import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ActivityConfig } from './model';
import { currentPerson, type ActivityAction, type ActivityState } from './state';
import { counterAccept, counterCols, counterLabel, counterLines, counterPlaces, counterRules, counterTargets, counterVoters, countersOf, ownerOf } from './counters';
import { Picture } from './ActivityStage';
import { CounterEnd, CounterRoad } from './startFinish';
import { pieceLetters, playerColour, playerColours, usePhone, usePinned } from './players';
import { MainWords } from './richText';
import './games.css';

type Props = { c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void };

// Counters on a board (board 22): spaces joined by lines. Choose one of your counters, then a space it can reach,
// and say something with the language on that space. The group accepts the move, or says not yet.
export function Counters({ c, s, selfId, teacher, canAct, send }: Props) {
  const game = useRef<HTMLDivElement>(null);
  usePinned(game, usePhone());
  const cols = counterCols(c), rows = Math.max(1, Math.ceil(c.items.length / cols));
  const places = counterPlaces(c, s), lines = counterLines(c);
  const turn = currentPerson(s), playing = teacher ? turn?.id ?? '' : selfId;
  const myTurn = !!turn && (teacher || turn.id === selfId) && canAct && !s.counterMove;
  const mine = myTurn ? countersOf(c, playing) : [];
  const [chosen, setChosen] = useState('');
  useEffect(() => { setChosen(mine.length === 1 ? mine[0] : ''); }, [turn?.id, s.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = chosen && myTurn ? counterTargets(c, s, chosen) : [];
  const nameOf = (id: string) => (id === selfId && !teacher ? 'You' : s.people.find(p => p.id === id)?.name ?? 'Someone');
  const colours = playerColours(s.people);
  const colourOf = (playerId: string) => playerColour(colours[playerId]);
  const itemOf = (id: string) => c.items.find(i => i.id === id);
  const at = (n: number) => ({ x: (n % cols) + .5, y: Math.floor(n / cols) + .5 });
  const index = (id: string) => c.items.findIndex(i => i.id === id);
  const move = s.counterMove;
  const tapSpace = (id: string) => {
    if (!myTurn) return;
    if (chosen && targets.includes(id)) { send({ type: 'counterPropose', counter: chosen, to: id }); return; }
    const here = mine.filter(k => places[k] === id);
    if (here.length) setChosen(here[(here.indexOf(chosen) + 1) % here.length]);
  };
  const scoreOf = (id: string) => s.scores[s.people.find(p => p.id === id)?.teamId ?? id] ?? 0;
  const voters = move ? counterVoters(s, move.by) : [];
  const myVote = move ? move.votes[selfId] : undefined;
  const last = s.counterLast;
  const lastText = !last ? '' : last.ok
    ? `${nameOf(last.by)} moved to “${counterLabel(itemOf(last.to))}”.${last.bumped?.length ? ` ${[...new Set(last.bumped.map(ownerOf))].map(nameOf).join(' and ')} went back to Start.` : ''}`
    : `Not yet. ${last.by === selfId && !teacher ? 'Your' : `${nameOf(last.by)}’s`} counter stays where it is.`;
  return <div className="ct" ref={game} style={{ ['--ct-cols' as string]: cols, ['--ct-rows' as string]: rows } as CSSProperties}>
    {s.counterWinner && <p className="ct-win" role="status">{s.counterWinner === selfId && !teacher ? 'You win.' : `${nameOf(s.counterWinner)} wins.`}</p>}
    <div className="ct-board">
      <svg className="ct-lines pa-ct-lines" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true">
        <CounterRoad lines={lines.map(([a, b]) => [at(index(a)), at(index(b))])} />
        {move && (() => { const p = at(index(move.from)), q = at(index(move.to)); return <line className="ct-move" x1={p.x} y1={p.y} x2={q.x} y2={q.y} />; })()}
      </svg>
      {c.items.map((item, n) => {
        const here = Object.entries(places).filter(([, where]) => where === item.id).map(([id]) => id);
        const target = targets.includes(item.id), has = here.some(k => mine.includes(k));
        const label = `Space ${n + 1}: ${counterLabel(item)}.${here.length ? ` Counters: ${here.map(k => nameOf(ownerOf(k))).join(', ')}.` : ''}${target ? ' You can move here.' : ''}${move?.to === item.id ? ' The move waiting for the group.' : ''}`;
        return <button type="button" key={item.id} className={`ct-space ${item.special ?? ''} ${here.length ? 'held' : ''} ${target ? 'target' : ''} ${has && myTurn ? 'yours' : ''} ${move?.to === item.id ? 'pending' : ''}`}
          style={{ gridColumn: n % cols + 1, gridRow: Math.floor(n / cols) + 1 }} aria-label={label} disabled={!myTurn || (!target && !has)} onClick={() => tapSpace(item.id)}>
          {item.special === 'start' || item.special === 'finish' ? <CounterEnd item={item} special={item.special} /> : <>
          <b className="ct-n" aria-hidden="true">{n + 1}</b>
          {item.picture?.src && <Picture item={item} />}{item.title.trim() && <span className="ct-text"><MainWords item={item} text={counterLabel(item)} /></span>}</>}
          {here.length > 0 && <span className="ct-slot" style={{ ['--n' as string]: here.length } as CSSProperties} aria-hidden="true">{here.map(k => <i key={k} className={`ct-counter ${k === chosen ? 'chosen' : ''}`} style={{ ['--c' as string]: colourOf(ownerOf(k)) } as CSSProperties}>{pieceLetters(s.people.find(p => p.id === ownerOf(k)) ?? { id: '', name: '?' })}{countersOf(c, ownerOf(k)).length > 1 && <sub>{k.slice(k.lastIndexOf(':') + 1)}</sub>}</i>)}</span>}
        </button>;
      })}
    </div>
    {s.phase === 'running' && move && <div className="ct-ask" role="group" aria-label="The move waiting for the group">
      <p><b>{move.by === selfId && !teacher ? 'Use the language on the space, then wait for your group.' : `${nameOf(move.by)} wants to move to this space.`}</b></p>
      <blockquote className="ct-language">{counterLabel(itemOf(move.to))}</blockquote>
      {teacher ? <div className="ct-acts" data-keys=""><button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'counterVote', moveId: move.id, accept: true })}>Accept the move</button><button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'counterVote', moveId: move.id, accept: false })}>Not yet</button><button type="button" className="btn link small" disabled={!canAct} onClick={() => send({ type: 'counterCancel' })}>Take it back</button></div>
        : move.by === selfId ? <div className="ct-acts" data-keys=""><span className="hint">{counterAccept(c) === 'teacher' || !voters.length ? 'Your teacher decides.' : `${Object.keys(move.votes).length} of ${voters.length} have answered.`}</span>{!Object.keys(move.votes).length && <button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'counterCancel' })}>Take it back</button>}</div>
        : c.settings.playTeams ? <p className="hint" role="status">Your teacher decides.</p>
        : myVote !== undefined ? <p className="hint" role="status">{myVote ? 'You accepted the move.' : 'You said not yet.'} {counterAccept(c) === 'teacher' ? 'Your teacher decides.' : 'Waiting for the others.'}</p>
        : <><p className="ct-q">Did {nameOf(move.by)} use the language well?</p><div className="ct-acts" data-keys=""><button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'counterVote', moveId: move.id, accept: true })}>Accept</button><button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'counterVote', moveId: move.id, accept: false })}>Not yet</button></div></>}
    </div>}
    {s.phase === 'running' && !move && turn && <div className="ct-ask">
      <p><b>{myTurn ? (teacher ? `${turn.name}’s turn.` : 'Your turn.') : `${turn.name}’s turn.`}</b> {myTurn ? (chosen ? (targets.length ? 'Tap one of the marked spaces.' : countersOf(c, turn.id).length > 1 ? 'This counter can’t move. Choose another counter, or pass.' : 'This counter can’t move now, so pass this turn.') : 'Choose one of your counters.') : `Wait while ${turn.name} chooses a space.`}</p>
      {myTurn && <div className="ct-acts" data-keys=""><button type="button" className="btn" onClick={() => send({ type: 'counterPass' })}>{teacher ? `Pass ${turn.name}’s turn` : 'Pass my turn'}</button></div>}
    </div>}
    {lastText && <p className="ct-status" role="status">{lastText}</p>}
    <p className="ct-scores">{s.people.map(p => <span key={p.id}><i className="ct-counter" style={{ ['--c' as string]: colourOf(p.id) } as CSSProperties} aria-hidden="true">{pieceLetters(p)}</i>{nameOf(p.id)} {scoreOf(p.id)}</span>)}</p>
    <details className="ct-rules"><summary>The rules</summary><ul>{counterRules(c).map((r, n) => <li key={n}>{r}</li>)}</ul></details>
  </div>;
}
