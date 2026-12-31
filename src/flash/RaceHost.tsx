import { WinActions, Window } from '../components/Window';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import type { JSONContent } from '@tiptap/react';
import { ask } from '../lib/ask';
import { newId } from '../lib/tasks';
import { useOf, type Deck, type DeckUse } from './deck';
import {
  answeredCount, isRight, joinTeams, makeTeams, placeLabel, progressOf, RACE_MAX, RACE_SECONDS, raceQuestions, scoreQuestion, standing, teamOf,
  type RaceState, type RaceWho,
} from './race';
import { endRace, learnerOfAnswers, patchRace, raceCards, startRace } from './raceLive';
import { quotedEnd } from '../lib/fullStop';
import './race.css';

// Flashcards race in Teach live, on the teacher's side: choosing the cards and the teams
// (RaceSetup), and the race on the classroom screen (RaceBoard), which asks each question, shows the
// answer and the teams' progress, and scores. Phones get the questions in the same live session
// (RacePhone.tsx). Each learner's answers go to their own flashcard records, as race answers.

// The flashcard sets in a lesson that a race can use: each flashDeck element with its cards.
export type RaceDeck = { deckKey: string; title: string; deck: Deck; use: DeckUse; task: string };
export function decksIn(tasks: { title: string; content: JSONContent | null }[]): RaceDeck[] {
  const out: RaceDeck[] = [];
  for (const t of tasks) {
    const walk = (n: JSONContent) => {
      if (n.type === 'flashDeck' && n.attrs?.deck && (n.attrs.deck as Deck).cards?.length) {
        const deck = n.attrs.deck as Deck;
        out.push({ deckKey: 'n_' + String(n.attrs.id ?? ''), title: deck.title || 'Flashcards', deck, use: useOf(n.attrs.use as Partial<DeckUse> | null), task: t.title });
      }
      n.content?.forEach(walk);
    };
    if (t.content) walk(t.content);
  }
  // Cards marked for a race first.
  return out.sort((a, b) => Number(!!b.use.race) - Number(!!a.use.race));
}

type Person = { id: string; name: string };
const KEY = (id: string) => `ll.raceKey.${id}`;

export function RaceSetup({ classId, itemId, decks, people, onClose, onStarted, onEdit }: { onEdit?: () => void; classId: string; itemId: string; decks: RaceDeck[]; people: Person[]; onClose: () => void; onStarted: () => void }) {
  const [pick, setPick] = useState(decks[0]?.deckKey ?? '');
  const [who, setWho] = useState<RaceWho>('own');
  const [teams, setTeams] = useState(Math.min(3, Math.max(2, Math.ceil(people.length / 4))));
  const [seconds, setSeconds] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = decks.find((d) => d.deckKey === pick);
  const cards = useMemo(() => (chosen ? raceCards(chosen.deck.cfg, chosen.deck.cards, chosen.use.ask) : []), [chosen]);
  const usable = useMemo(() => raceQuestions(cards, RACE_MAX, () => 0.5).qs.length, [cards]);
  async function start() {
    if (!chosen || busy) return;
    setBusy(true);
    setError('');
    try {
      const { qs, key } = raceQuestions(cards);
      const id = 'r' + newId();
      // The answers stay on this screen (and in this tab, if it reloads): phones never get them early.
      try { sessionStorage.setItem(KEY(id), JSON.stringify(key)); } catch { /* fine: the lesson has them */ }
      const now = Date.now();
      await startRace(classId, { id, deckKey: chosen.deckKey, itemId, title: chosen.title, who, ask: chosen.use.ask, teams: makeTeams(people.map((p) => p.id), teams), n: teams, qs, i: 0, phase: 'lobby', startedAt: now, seconds, at: now });
      onStarted();
    } catch {
      setError('We couldn’t start the race. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window title="Flashcards race" size="md" className="race-setup" onClose={onClose}>
      {!decks.length ? (
          <>
            <p className="hint">There are no flashcards in this lesson yet. Edit the lesson, press Add to task, then Flashcards race, and choose a set. Then start the race here.</p>
            {onEdit && <WinActions>
              <button type="button" className="btn" onClick={onClose}>Close</button>
              <button type="button" className="btn primary" onClick={onEdit}>Edit the lesson</button>
            </WinActions>}
          </>
        ) : (
          <>
            <p className="hint">Teams race on the classroom screen, and learners answer on their phones. Each learner’s answers go to their flashcard progress as race answers.</p>
            <fieldset className="race-field">
              <legend>Cards</legend>
              {decks.map((d) => (
                <label key={d.deckKey} className={'race-deck' + (pick === d.deckKey ? ' on' : '')}>
                  <input type="radio" name="race-deck" checked={pick === d.deckKey} onChange={() => setPick(d.deckKey)} />
                  <span><b>{d.title}</b><span className="hint">{d.deck.cards.length === 1 ? '1 card' : `${d.deck.cards.length} cards`} · in “{d.task || 'Untitled task'}”</span></span>
                </label>
              ))}
            </fieldset>
            <fieldset className="race-field">
              <legend>Who answers</legend>
              <span className="seg small-seg" role="radiogroup" aria-label="Who answers">
                <button type="button" role="radio" aria-checked={who === 'own'} className={who === 'own' ? 'on' : ''} onClick={() => setWho('own')}>Each learner on their phone</button>
                <button type="button" role="radio" aria-checked={who === 'team'} className={who === 'team' ? 'on' : ''} onClick={() => setWho('team')}>One device for each team</button>
              </span>
              <span className="hint">{who === 'own' ? 'Each learner answers. A team’s score is the percentage of its learners with the right answer.' : 'The team agrees and one person answers. Turns on a shared device aren’t added to any learner’s progress.'}</span>
            </fieldset>
            <div className="race-row">
              <label className="race-num">Teams
                <NSelect value={teams} onChange={(e) => setTeams(Number(e.target.value))}>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</NSelect>
              </label>
              <label className="race-num">Time for each question
                <NSelect value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>{RACE_SECONDS.map((n) => <option key={n} value={n}>{n} seconds</option>)}</NSelect>
              </label>
            </div>
            <p className="hint" role="status">
              {usable < 1 ? 'You can’t use these cards in a race. Each card needs words on both sides, and you need at least two different answers.'
                : `${usable === 1 ? '1 question' : `${usable} questions`}, from ${chosen?.deck.cards.length ?? 0} cards. ${people.length ? `${people.length === 1 ? '1 learner' : `${people.length} learners`} in ${Math.min(teams, Math.max(1, people.length))} ${Math.min(teams, Math.max(1, people.length)) === 1 ? 'team' : 'teams'}.` : 'No learners have joined the lesson yet. They’re put in a team when they join.'}`}
            </p>
            {error && <p className="error" role="alert">{error}</p>}
            <WinActions>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={!chosen || usable < 1 || busy} onClick={() => void start()}>{busy ? 'Starting…' : 'Start the race'}</button>
            </WinActions>
          </>
        )}
    </Window>
  );
}

// The race on the classroom screen. Only the teacher's screen moves it on and scores it. people are the learners in
// the lesson now; everyone is the class list, for the name of a learner who has left.
export function RaceBoard({ classId, race, decks, people, everyone }: { classId: string; race: RaceState; decks: RaceDeck[]; people: Person[]; everyone: Person[] }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(t); }, []);
  // The answer key: kept in this tab when the race started, else made again from the lesson's cards.
  const key = useMemo<Record<string, string>>(() => {
    try { const k = JSON.parse(sessionStorage.getItem(KEY(race.id)) || 'null'); if (k) return k; } catch { /* fine */ }
    const d = decks.find((x) => x.deckKey === race.deckKey);
    return d ? Object.fromEntries(raceCards(d.deck.cfg, d.deck.cards, race.ask).map((c) => [c.id, c.answer.trim()])) : {};
  }, [race.id, race.deckKey, race.ask, decks]);
  const names = useMemo(() => new Map([...everyone, ...people].map((p) => [p.id, p.name])), [people, everyone]);
  const here = new Set(people.map((p) => p.id));
  const learnerOf = learnerOfAnswers(race);
  const q = race.qs[race.i];
  const left = Math.max(0, Math.ceil((race.startedAt + race.seconds * 1000 - now) / 1000));
  const count = answeredCount(race, learnerOf, here);
  // A learner who joins the lesson goes into a team by themselves; once the race is on, into one that is racing.
  const joining = race.phase === 'end' ? '' : people.filter((p) => !teamOf(race, p.id)).map((p) => p.id).join(' ');
  useEffect(() => {
    if (joining) void patchRace(classId, { teams: joinTeams(race.teams, joining.split(' '), race.phase === 'lobby' ? race.n : 0) }).catch(() => {});
  }, [joining]); // eslint-disable-line react-hooks/exhaustive-deps
  const revealing = useRef(false);
  async function reveal() {
    if (!q || race.phase !== 'question' || revealing.current) return;
    revealing.current = true;
    try {
      const right = key[q.card] ?? '';
      const s = scoreQuestion(race, right, learnerOf, here);
      await patchRace(classId, { phase: 'reveal', right, scores: s.scores, gained: s.gained, times: s.times });
    } finally { revealing.current = false; }
  }
  // Time up, or everyone has answered: the answer shows by itself.
  useEffect(() => {
    if (race.phase === 'question' && (left === 0 || (count.of > 0 && count.answered >= count.of))) void reveal();
  }, [race.phase, left, count.answered, count.of]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask1 = () => patchRace(classId, { phase: 'question', startedAt: Date.now(), right: null, gained: null });
  const next = () => (race.i + 1 < race.qs.length ? patchRace(classId, { i: race.i + 1, phase: 'question', startedAt: Date.now(), right: null, gained: null }) : patchRace(classId, { phase: 'end', right: null }));
  const remix = () => patchRace(classId, { teams: makeTeams(people.map((p) => p.id), race.n ?? Math.max(1, Object.keys(race.teams).length)) });
  async function close() {
    if (race.phase !== 'end' && !(await ask('End the race? You’ll lose the scores, and learners will go back to the lesson. Answers you’ve already shown stay in their flashcard progress. You can’t undo this.', { ok: 'End the race' }))) return;
    try { sessionStorage.removeItem(KEY(race.id)); } catch { /* fine */ }
    await endRace(classId);
  }
  const order = standing(race);
  const teamsOf = Object.entries(race.teams);
  const empty = teamsOf.every(([, t]) => !(t.members ?? []).length);
  return (
    <section className="race-screen" role="dialog" aria-modal="false" aria-labelledby="race-h">
      <header className="race-top">
        <span className="race-k">Flashcards race</span>
        <h2 id="race-h">{race.title}</h2>
        <span className="race-step">{race.phase === 'lobby' ? `${race.qs.length} questions` : race.phase === 'end' ? 'Finished' : `Question ${race.i + 1} of ${race.qs.length}`}</span>
        <button type="button" className="btn small-btn" onClick={() => void close()}>{race.phase === 'end' ? 'Close the race' : 'End the race'}</button>
      </header>
      <div className="race-body">
        <ol className="race-teams" aria-label="Teams">
          {teamsOf.map(([id, t]) => {
            const place = order.find((o) => o.id === id);
            const g = race.gained?.[id];
            return (
              <li key={id} style={{ ['--team' as string]: t.color }}>
                <span className="race-team-n"><i aria-hidden="true" />{t.name}{race.phase === 'end' && place && <em>{placeLabel(place.place)}</em>}</span>
                <span className="race-track" aria-hidden="true"><b style={{ width: `${Math.round(progressOf(race, id) * 100)}%` }} /></span>
                <span className="race-score">{race.scores?.[id] ?? 0}{race.phase === 'reveal' && typeof g === 'number' && <small> +{g}</small>}</span>
                {race.phase === 'lobby' && <span className="race-members">{(t.members ?? []).map((m) => names.get(m) ?? 'A learner').join(', ') || 'No one yet'}</span>}
              </li>
            );
          })}
        </ol>
        {race.phase === 'lobby' && (
          <div className="race-card race-lobby">
            <p className="race-big">{empty ? 'Waiting for learners to join the lesson.' : 'Find your team on your phone.'}</p>
            <p className="hint">{race.who === 'own' ? 'Everyone answers on their own phone. A team’s score is the percentage of its learners with the right answer.' : 'One device for each team. Agree, then one of you answers.'}</p>
            <div className="race-actions">
              <button type="button" className="btn" onClick={() => void remix()}>Mix the teams again</button>
              <button type="button" className="btn primary" disabled={empty} onClick={() => void ask1()}>Ask the first question</button>
            </div>
          </div>
        )}
        {(race.phase === 'question' || race.phase === 'reveal') && q && (
          <div className="race-card">
            {q.pic && <img className="race-pic" src={q.pic} alt="" />}
            <p className="race-big">{q.prompt || 'What’s in the picture?'}</p>
            <ul className="race-opts">
              {q.options.map((o, n) => (
                <li key={o} className={race.phase === 'reveal' ? (isRight(o, race.right ?? '') ? 'ok' : 'off') : ''}><i>{'abcd'[n]}</i>{o}</li>
              ))}
            </ul>
            <div className="race-foot">
              {race.phase === 'question' ? <>
                <span role="status">{count.answered} of {count.of} answered · {left} s</span>
                <button type="button" className="btn primary" onClick={() => void reveal()}>Show the answer</button>
              </> : <>
                <span role="status">The answer is {quotedEnd(race.right ?? '')}</span>
                <button type="button" className="btn primary" onClick={() => void next()}>{race.i + 1 < race.qs.length ? 'Next question' : 'See the results'}</button>
              </>}
            </div>
          </div>
        )}
        {race.phase === 'end' && (
          <div className="race-card race-end">
            <p className="race-big">{order[0] ? `${order[0].team.name} ${order.filter((o) => o.place === 1).length > 1 ? 'share first place' : 'win'}` : 'The race is over'}</p>
            <ol className="race-podium">{order.map((o) => <li key={o.id} style={{ ['--team' as string]: o.team.color }}><b>{placeLabel(o.place)}</b><span>{o.team.name}</span><span>{o.score}</span></li>)}</ol>
            <p className="hint">{race.who === 'own' ? 'Each learner’s answers are in their flashcard progress, as race answers.' : 'Answers on a shared device aren’t added to any learner’s progress.'}</p>
          </div>
        )}
      </div>
    </section>
  );
}
