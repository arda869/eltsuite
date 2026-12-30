import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Crossword } from '../components/PackRender';
import type { PackKey } from '../lib/pack';
import { NSelect } from '../components/Select';
import type { ActivityConfig, ActivityItem } from './model';
import { ALPHABET, livesOf, sideOf, slotCells, wordOf, type CrosswordSlot, type GameKind } from './gameModel';
import { cellsToFill, crosswordAnswer, givenCells, wordsRight, type CrosswordGame, type HangmanGame } from './teamGames';
import type { PairStageProps } from './PairStage';
import type { ActivityState } from './state';
import './team-games.css';
import { WAY_NAME, WAY_NAME_LEARNER, wayOfSettings } from './way';
import { IN_FILE } from '../offline/inFile';

// The live screens for back to the board, paired crossword and hangman. Learners get only what their own
// view holds (see gameStateForLearner and gameConfigForLearner); teachers see the whole room. The teacher's
// screen may be on the board, so it shows a hangman word only once it is finished, and crossword answers
// only when the teacher asks.

const nameOf = (s: ActivityState, id: string, selfId = '') => id === selfId ? 'You' : s.people.find(p => p.id === id)?.name ?? 'Learner';
const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function TeamGameStage(props: PairStageProps) {
  switch (props.c.kind as GameKind) {
    case 'backToBoard': return <BackToBoard {...props} />;
    case 'pairedCrossword': return <PairedCrossword {...props} />;
    case 'hangman': return <Hangman {...props} />;
  }
  return null;
}

/* ---------- 4.12 Back to the board ---------- */
function Scores({ c, s, selfId }: Pick<PairStageProps, 'c' | 's' | 'selfId'>) {
  const b = s.board;
  if (!b) return null;
  const teams = !!c.settings.teamScoring && s.people.some(p => p.teamId);
  const keys = teams ? [...new Set(s.people.map(p => p.teamId ?? p.id))] : s.people.map(p => p.id);
  const label = (k: string) => teams ? c.settings.teamNames?.[k] ?? nameOf(s, k) : nameOf(s, k, selfId);
  const mine = teams ? s.people.find(p => p.id === selfId)?.teamId ?? selfId : selfId;
  return <div className="ca-pair-teams small ca-tg-scores" aria-label={teams ? 'Team points' : 'Points'}>{[...keys].sort((x, y) => (b.scores[y] ?? 0) - (b.scores[x] ?? 0)).map(k =>
    <div key={k} className={k === mine ? 'me' : ''}><b>{k === mine && teams ? `${label(k)} (your team)` : label(k)}</b><span>{b.scores[k] ?? 0}</span><span>{(b.scores[k] ?? 0) === 1 ? 'point' : 'points'}</span></div>)}</div>;
}

function BackToBoard(props: PairStageProps) {
  const { c, s, selfId, teacher, canAct, send, picture, avatar, Private, Wait, inPane } = props;
  const b = s.board;
  if (!b) return <Wait title="Waiting for the first word">Your teacher will start the game.</Wait>;
  const teams = !!c.settings.playTeams; // one of the team guesses, and the others explain
  const total = b.total ?? c.items.length, guesser = s.people.find(p => p.id === b.guesser);
  const where = <><b>{b.done ? `All ${plural(total, 'word')} played` : `Word ${b.at + 1} of ${total}`}</b>{guesser && !b.done && <span className="ca-pair-tag open">{guesser.id === selfId ? 'You’re guessing' : `${guesser.name} is guessing`}</span>}</>;
  const word = (item: ActivityItem | undefined) => item ? <div className="ca-tg-word">{item.picture?.src ? picture(item.picture) : null}{wordOf(item) && <span>{wordOf(item)}</span>}</div> : null;
  const history = b.turns.length > 0 && <ol className="ca-tg-turns" aria-label="Words so far">{b.turns.map((t, n) => {
    const item = c.items.find(i => i.id === t.item);
    return <li key={n} className={t.result === 'got' ? 'ok' : ''}><span>{item ? wordOf(item) || item.picture?.alt : 'Word'}</span><small>{t.result === 'got' ? `Guessed by ${nameOf(s, t.guesser, teacher ? '' : selfId)}` : 'Skipped'}</small></li>;
  })}</ol>;

  // The word stays covered until the teacher shows it, so it never goes up while the guesser can still see the board.
  const covered = !b.done && b.shown === false, first = !b.turns.length;

  if (teacher) {
    const item = c.items[b.at];
    return <div className="ca-tg-board-host">
      <div className="ca-pair-bar">{where}{!b.done && <label className="ca-setting ca-tg-guesser">{teams ? 'Team guessing' : 'Guesser'}<NSelect value={b.guesser} disabled={!canAct} onChange={e => send({ type: 'boardGuesser', to: e.target.value })}>{s.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label>}</div>
      {b.done ? <p className="ca-pair-end" role="status">That was the last word.</p> : covered ? <>
        <div className="ca-tg-board covered" aria-label="The board">
          <small>{guesser ? <>{avatar(guesser, 24)}{guesser.name} is guessing {first ? 'first' : 'next'}.</> : 'Choose who guesses.'}</small>
          <div className="ca-tg-cover"><b>The word is covered</b><span>Show it when {teams && guesser ? `one of ${guesser.name}` : guesser?.name ?? 'the guesser'} is sitting with their back to the board.</span></div>
        </div>
        <div className="ca-pair-foot"><p>No one sees the word until you show it. {teams ? 'The next team guesses after each correct word. You can choose another team now.' : <>{c.settings.guesserChange === 'teacher' ? 'The guesser stays the same until you choose another.' : 'The next learner guesses after each correct word.'} You can choose another guesser now.</>}</p>
          {!inPane && <button type="button" className="btn primary" disabled={!canAct || !guesser} onClick={() => send({ type: 'boardShow', at: b.at })}>Show the word</button>}</div>
      </> : <>
        <div className="ca-tg-board" aria-label="The word on the board">
          <small>{guesser ? <>{avatar(guesser, 24)}{guesser.name} is guessing. Explain the word without saying it.</> : 'Explain the word without saying it.'}</small>
          {word(item)}
        </div>
        <div className="ca-pair-foot"><p>{teams ? 'If you skip a word, the same team keeps guessing. If you choose another team now, this word is skipped, because they’ve seen it.' : 'The guesser never sees the word on their phone. If you skip a word, the guesser stays the same. If you choose another guesser now, this word is skipped, because they’ve seen it.'}</p>
          {!inPane && <><button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'boardSkip', at: b.at })}>Skip</button>
          <button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'boardGot', at: b.at })}>{guesser ? `${guesser.name} got it` : 'Got it'}</button></>}</div>
      </>}
      <Scores c={c} s={s} selfId={selfId} />
      {history}
    </div>;
  }

  // A learner's view holds only the word on the board now, and none for the guesser or while it is covered.
  const guessing = b.guesser === selfId, item = b.done || covered ? undefined : c.items[0];
  return <div className="ca-tg-board-host learner">
    <div className="ca-pair-bar">{where}</div>
    {b.done ? <p className="ca-pair-end" role="status">That was the last word.</p>
      : guessing ? <div className="ca-tg-guessing" role="status"><b>{covered ? (first ? 'You’re guessing first' : 'You’re guessing next') : 'You’re guessing'}</b><span>Sit with your back to the board. Listen to your class and say the word.</span></div>
        : item ? <Private label={`${guesser?.name ?? 'The guesser'} can’t see this`}><div className="ca-tg-explain"><small>Explain this word to {guesser?.name ?? 'the guesser'}. Don’t say it.</small>{word(item)}</div></Private>
          : teams && !covered ? <Wait title={`${guesser?.name ?? 'A team'} is guessing`}>The word is on the class board.</Wait>
          : <Wait title="Waiting for the next word">{guesser ? s.people.find(p => p.id === selfId)?.teacher ? `Show it with the button in the pane when ${guesser.name} is ready.` : `Your teacher will show it when ${guesser.name} is ready.` : 'Your teacher will put a word on the board.'}</Wait>}
    <Scores c={c} s={s} selfId={selfId} />
    {b.done && history}
  </div>;
}

/* ---------- 4.13 Paired crossword ---------- */
type CwClue = { n: number; dir: string; row: number; col: number; len: number; clue: ReactNode };

function PairedCrossword(props: PairStageProps) {
  const { c, s, selfId, teacher, canAct, send, avatar, Wait, inPane, showKey = false, onShowKey } = props;
  const cw = s.crossword;
  const role = cw?.roles[selfId];
  const server = s.answers[selfId] ?? {};
  const [cells, setCells] = useState<Record<string, string>>(server);
  const sentAt = useRef(-1), revision = s.actorRevisions?.[selfId] ?? 0;
  useEffect(() => { setCells(s.answers[selfId] ?? {}); sentAt.current = -1; }, [c.id, s.phase, s.startedAt, selfId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Letters save a moment after typing stops, one save at a time, so nothing typed is lost.
  // A save that hasn't come back as a new revision after a few seconds didn't arrive, so it goes again.
  const changed = JSON.stringify(cells) !== JSON.stringify(server);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (teacher || !changed || !canAct) return;
    const waiting = sentAt.current === revision;
    const t = window.setTimeout(() => {
      if (waiting) { sentAt.current = -1; setRetry(n => n + 1); }
      else { sentAt.current = revision; send({ type: 'cwFill', cells }); }
    }, waiting ? 4000 : 700);
    return () => window.clearTimeout(t);
  }, [cells, changed, canAct, revision, teacher, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cw) return <Wait title="Waiting for your half">Your teacher will start the activity.</Wait>;
  const revealed = s.phase === 'revealed';
  const words = Object.fromEntries(c.items.map(i => [i.id, wordOf(i)]));
  const clueOf = (id: string) => c.items.find(i => i.id === id)?.clue?.trim() ?? '';
  // The word and its clue are marked, so each is typed where it is in the lesson editor.
  const lineOf = (id: string) => <><span data-typed-item={`${id}:title`} style={{ textTransform: 'uppercase' }}>{words[id]}</span>{clueOf(id) && <> · <span data-typed-item={`${id}:clue`}>{clueOf(id)}</span></>}</>;
  // A clue line gives the word and its clue only where this screen may show them; otherwise it says who to ask.
  const data = (shown: (slot: CrosswordSlot) => boolean, ask: (slot: CrosswordSlot) => string) => ({ rows: cw.rows, cols: cw.cols, clues: cw.slots.map((slot): CwClue =>
    ({ n: slot.n, dir: slot.dir, row: slot.row, col: slot.col, len: slot.len, clue: shown(slot) ? lineOf(slot.item) : ask(slot) })) });
  const grid = { '--cw-cols': cw.cols, '--cw-rows': cw.rows } as CSSProperties;
  const answerKey = (): PackKey => { const key = crosswordAnswer(c, cw); return { kind: 'pack', t: 'crossword', k: { layout: cw.slots.map(slot => ({ word: slotCells(slot).map(k => key[k] ?? '').join(''), clue: '', row: slot.row, col: slot.col, dir: slot.dir })) } }; };

  if (teacher) {
    const byRole = (r: 'a' | 'b') => s.people.filter(p => cw.roles[p.id] === r);
    const key = crosswordAnswer(c, cw);
    return <div className="ca-tg-cw-host">
      <div className="ca-pair-bar"><b>{revealed ? 'Both halves showing' : 'Each half is private'}</b><span className="ca-pair-tag">{plural(cw.slots.filter(x => x.dir === 'across').length, 'across word')} · {plural(cw.slots.filter(x => x.dir === 'down').length, 'down word')}</span>{!revealed && !inPane && <label className="ca-pair-check"><input type="checkbox" checked={showKey} onChange={e => onShowKey?.(e.target.checked)} />Show the answers</label>}</div>
      <ul className="ca-tg-cw-people" aria-label="Learners and their halves">{s.people.map(p => {
        const r = cw.roles[p.id]; if (!r) return null;
        const theirs = cw.slots.filter(x => x.dir !== sideOf(r)).length, right = wordsRight(c, cw, r, s.answers[p.id]).length;
        return <li key={p.id}>{avatar(p, 24)}<b>{p.name}</b><span className="ca-pair-tag">{r === 'a' ? 'A · across' : 'B · down'}</span><small>{right} of {theirs} {theirs === 1 ? 'word' : 'words'} right</small>{s.completed?.includes(p.id) && <span className="ca-pair-tag done">Finished</span>}</li>;
      })}</ul>
      {(['a', 'b'] as const).every(r => byRole(r).length) ? null : <p className="hint" role="note">Everyone has the same half. Add a learner to the group, or restart with pairs.</p>}
      <div className="ca-tg-cw" style={grid}><Crossword id={`cw-${c.id}-host`} data={data(() => revealed || showKey, slot => slot.dir === 'across' ? 'Learner A explains this word' : 'Learner B explains this word')} value={{}} given={revealed || showKey ? key : {}} locked num={() => null} /></div>
      {!revealed && !showKey && <p className="hint">The words don’t show here, so you can put this screen on the board. Press Show the answers to see them.</p>}
    </div>;
  }

  const own = !!s.people.find(p => p.id === selfId)?.teacher; // the teacher plays with one learner
  if (!role) return <Wait title="Waiting for your half">Your teacher will give you the across or the down words.</Wait>;
  const partners = cw.partners ?? [];
  const partnerName = partners.length ? list(partners.map(id => nameOf(s, id))) : 'your partner';
  const given = givenCells(cw, role, words);
  const open = cellsToFill(cw, role), filled = open.filter(k => cells[k]).length, done = s.completed?.includes(selfId);
  return <div className="ca-tg-cw-host learner">
    <div className="ca-pair-bar"><b>You’re learner {role.toUpperCase()}</b><span className="ca-pair-tag open">{role === 'a' ? 'The across words' : 'The down words'}</span></div>
    {revealed ? <p className="ca-tg-cw-lead" role="status">{own ? 'Both halves are showing.' : 'Your teacher is showing both halves.'} Green letters are right.</p>
      : <p className="ca-tg-cw-lead">Explain your {sideOf(role)} words to {partnerName} without saying them. Write in the {role === 'a' ? 'down' : 'across'} words {partners.length === 1 ? `${partnerName} explains` : 'your partner explains'}.</p>}
    <div className="ca-tg-cw" style={grid}><Crossword id={`cw-${c.id}`} data={data(slot => revealed || slot.dir === sideOf(role), () => partners.length === 1 ? `Ask ${partnerName}` : 'Ask your partner')} value={revealed ? { ...cells, ...given } : cells} given={revealed ? undefined : given} onChange={v => setCells(Object.fromEntries(Object.entries(v as Record<string, string>).filter(([k, x]) => open.includes(k) && x)))} locked={s.phase !== 'running'} result={revealed ? answerKey() : null} num={() => null} /></div>
    {!revealed && <div className="ca-pair-foot"><p role="status">{filled} of {open.length} squares filled.</p>
      <button type="button" className="btn primary" disabled={!canAct || done} onClick={() => send({ type: 'cwDone' })}>{done ? 'Finished' : 'We’ve finished'}</button></div>}
    {done && !revealed && <p className="hint" role="status">{own ? 'Show both halves with the button in the pane.' : 'Your teacher will show both halves.'}</p>}
  </div>;
}

/* ---------- 4.14 Hangman ---------- */

/** The gallows, with the figure drawn one part at a time as the wrong guesses run out. */
export function Gallows({ wrong, lives }: { wrong: number; lives: number }) {
  const parts = ['M120 44a12 12 0 1 0 0.1 0', 'M120 68v40', 'M120 78l-18 18', 'M120 78l18 18', 'M120 108l-16 28', 'M120 108l16 28'];
  const shown = Math.min(parts.length, Math.ceil(wrong * parts.length / Math.max(1, lives)));
  return <svg className="ca-tg-gallows" viewBox="0 0 180 170" role="img" aria-label={`${plural(wrong, 'wrong guess', 'wrong guesses')} of ${lives}`}>
    <path className="frame" d="M20 160h90M44 160V14h76v18" />
    {parts.map((d, n) => <path key={n} className={n < shown ? 'on' : 'off'} d={d} />)}
  </svg>;
}

function Hangman(props: PairStageProps) {
  const { c, s, selfId, teacher, canAct, send, picture, Wait } = props;
  const hg = s.hangman;
  if (!hg) return <Wait title="Waiting for the first word">Your teacher will start the game.</Wait>;
  const mode = c.settings.mode, lives = livesOf(c), left = Math.max(0, lives - hg.wrong.length);
  const item = c.items.find(i => i.id === hg.item), clue = item?.clue?.trim();
  const playing = hg.status === 'playing', total = hg.total ?? c.items.length;
  const learnerPlays = !teacher && mode !== 'class';
  const tally = Object.values(hg.suggestions).reduce<Record<string, number>>((t, l) => ({ ...t, [l]: (t[l] ?? 0) + 1 }), {});
  const mine = hg.suggestions[selfId];
  const won = hg.results.filter(r => r.result === 'won').length;
  const outcome = !playing ? (hg.status === 'won' ? `Well guessed. The word is “${wordOf(item)}”.` : hg.status === 'lost' ? `No more guesses. The word was “${wordOf(item)}”.` : `The word was “${wordOf(item)}”.`) : '';
  const play = (letter: string) => {
    if (!canAct || !playing) return;
    if (teacher || learnerPlays) send({ type: 'hangGuess', letter, at: hg.at });
    else send({ type: 'hangSuggest', letter, at: hg.at });
  };
  const canMoveOn = !playing && !hg.done && (teacher || learnerPlays);
  return <div className={`ca-tg-hang ${teacher ? '' : 'learner'}`}>
    <div className="ca-pair-bar"><b>Word {Math.min(hg.at + 1, total)} of {total}</b><span className="ca-pair-tag">{(teacher ? WAY_NAME : WAY_NAME_LEARNER)[wayOfSettings(c.kind, c.settings)]}</span>{!playing && <span className={`ca-pair-tag ${hg.status === 'won' ? 'done' : 'no'}`}>{hg.status === 'won' ? 'Guessed' : hg.status === 'lost' ? 'Not guessed' : 'Shown'}</span>}</div>
    <div className="ca-tg-hang-main">
      <Gallows wrong={hg.wrong.length} lives={lives} />
      <div className="ca-tg-hang-word">
        <div className="ca-tg-letters" role="img" data-typed-item={item ? `${item.id}:title` : undefined} aria-label={playing ? `The word: ${hg.pattern.map(ch => ch === ' ' ? 'space' : ch || 'blank').join(', ')}` : wordOf(item)}>
          {hg.pattern.map((ch, n) => ch === ' ' ? <span key={n} className="ca-tg-space" aria-hidden="true" /> : <span key={n} className={`ca-tg-letter ${ch ? 'on' : ''}`} aria-hidden="true">{ch}</span>)}
        </div>
        {item?.picture?.src ? <div className="ca-tg-clue-pic">{picture(item.picture)}</div> : null}
        <p className="ca-tg-clue">{clue ? <>Clue: <span data-typed-item={`${item!.id}:clue`}>{clue}</span> </> : null}<span>{playing ? `${plural(left, 'wrong guess', 'wrong guesses')} left.` : outcome}</span></p>
        <div className="ca-tg-keys" role="group" aria-label={teacher || learnerPlays ? 'Choose a letter' : 'Suggest a letter'}>{ALPHABET.map(l => {
          const tried = hg.guessed.includes(l), bad = hg.wrong.includes(l), count = teacher ? tally[l] ?? 0 : 0;
          return <button key={l} type="button" aria-keyshortcuts={l.toUpperCase()} className={`ca-tg-key ${tried ? (bad ? 'bad' : 'good') : ''} ${mine === l ? 'mine' : ''} ${count ? 'asked' : ''}`} aria-pressed={!teacher && !learnerPlays ? mine === l : undefined}
            aria-label={`${l}${tried ? (bad ? ', not in the word' : ', in the word') : ''}${count ? `, suggested by ${count}` : ''}`} disabled={!canAct || !playing || tried} onClick={() => play(l)}>{l}{count > 0 && <small>{count}</small>}</button>;
        })}</div>
      </div>
    </div>
    {!teacher && !learnerPlays && playing && <p className="hint" role="status">{mine ? `You suggested ${mine}. Your teacher chooses which letter to play.` : 'Tap a letter to suggest it. Your teacher chooses which one to play.'}</p>}
    {!playing && <p className="ca-pair-end" role="status">{outcome}{hg.done ? ' That was the last word.' : ''}</p>}
    <div className="ca-pair-foot"><p>{teacher ? (mode === 'class' ? `${IN_FILE ? 'Ask learners for a letter, then choose it.' : 'Learners suggest a letter on their phones; you choose which one to play.'}${Object.keys(tally).length ? ` Suggested: ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} (${n})`).join(', ')}.` : ''}` : mode === 'groups' ? 'Each group plays its own word. Anyone in the group can choose a letter.' : 'Each learner plays alone.') : `${plural(won, 'word')} guessed so far.`}</p>
      {teacher && playing && <><button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'hangShow', at: hg.at })}>Show the word</button><button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'hangSkip', at: hg.at })}>Skip</button></>}
      {canMoveOn && <button type="button" className="btn primary" aria-keyshortcuts="Space" disabled={!canAct} onClick={() => send({ type: 'hangNext', at: hg.at })}>Next word</button>}
    </div>
    {hg.results.length > 0 && <ol className="ca-tg-turns" aria-label="Words so far">{hg.results.map(r => {
      const it = c.items.find(i => i.id === r.item);
      return <li key={r.item} className={r.result === 'won' ? 'ok' : ''}><span>{wordOf(it) || 'Word'}</span><small>{r.result === 'won' ? 'Guessed' : r.result === 'lost' ? 'Not guessed' : r.result === 'shown' ? 'Shown' : 'Skipped'}</small></li>;
    })}</ol>}
  </div>;
}

/** Live, beside the room tabs: every group's or pair's progress at a glance. */
export function GameRoomsSummary({ rooms }: { rooms: { id: string; name: string; config: ActivityConfig; state: ActivityState }[] }): ReactNode {
  const kind = rooms[0]?.config.kind;
  if (kind === 'hangman') return <div className="ca-pair-rooms" aria-label="Every group’s word">{rooms.map(r => {
    const hg: HangmanGame | undefined = r.state.hangman, total = r.config.items.length;
    return <section key={r.id}><h4>{r.name}</h4>{hg ? <><p>Word {Math.min(hg.at + 1, total)} of {total}</p><small>{plural(hg.results.filter(x => x.result === 'won').length, 'word')} guessed · {plural(hg.wrong.length, 'wrong guess', 'wrong guesses')} now</small></> : <p className="hint">Not started</p>}</section>;
  })}</div>;
  if (kind === 'pairedCrossword') return <div className="ca-pair-rooms" aria-label="Every pair’s crossword">{rooms.map(r => {
    const cw: CrosswordGame | undefined = r.state.crossword;
    const right = cw ? r.state.people.reduce((n, p) => n + (cw.roles[p.id] ? wordsRight(r.config, cw, cw.roles[p.id], r.state.answers[p.id]).length : 0), 0) : 0;
    const all = cw ? r.state.people.reduce((n, p) => n + (cw.roles[p.id] ? cw.slots.filter(x => x.dir !== sideOf(cw.roles[p.id])).length : 0), 0) : 0;
    return <section key={r.id}><h4>{r.name}</h4><p>{right} of {all} words written in</p><small>{r.state.completed?.length ?? 0} of {r.state.people.length} finished</small></section>;
  })}</div>;
  return null;
}
