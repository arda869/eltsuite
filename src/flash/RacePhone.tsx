import { useEffect, useRef } from 'react';
import { deckDocId } from './deck';
import { useProgress } from './study';
import { isRight, placeLabel, qKey, standing, teamOf, type RaceState } from './race';
import { sendRaceAnswer } from './raceLive';
import { quotedEnd } from '../lib/fullStop';
import './race.css';

// Flashcards race on a learner's phone, in the live lesson: their team, each question and its
// choices, then whether they were right. Short words for B1 learners.
// When each learner answers on their own phone, every answer the teacher's screen reveals is saved
// to their flashcard record for these cards, labelled as a race answer (evidence.ts): it moves
// nothing else, so it never counts as recall on their own. On one device for each team, nothing
// is saved to the learner signed in: the turns are the team's.
export function RacePhone({ classId, itemId, race, uid, learnerId }: { classId: string; itemId: string; race: RaceState; uid: string; learnerId: string }) {
  const mine = teamOf(race, learnerId);
  const saves = race.who === 'own' && !!mine;
  const at = saves ? { path: ['classes', classId, 'deckProgress', deckDocId(race.deckKey, uid)], extra: { uid, learnerId, deckKey: race.deckKey, itemId } } : null;
  const study = useProgress(`deck.${race.deckKey}`, at, saves ? 'own' : 'group');
  const q = race.qs[race.i];
  const k = qKey(race.i);
  const given = race.answers?.[uid]?.[k]?.v;
  // A team's answer on a shared device: the first one given by anyone in the team.
  const teamGiven = race.who === 'team' && mine ? Object.values(race.answers ?? {}).map((a) => a?.[k]).filter((a) => a && a.l && (mine[1].members ?? []).includes(a.l)).sort((a, b) => a!.t - b!.t)[0]?.v : undefined;
  const answer = given ?? teamGiven;
  // Each revealed question is saved once: the attempt's id is the race and the question.
  const saved = useRef<string>('');
  useEffect(() => {
    // No answer, nothing saved: a learner who only watched hasn't raced.
    if (!saves || race.phase !== 'reveal' || !q || !race.right || !given) return;
    const id = `${race.id}.${k}`;
    if (saved.current === id) return;
    saved.current = id;
    study.record({ id, card: q.card, mode: 'race', kind: 'choice', dir: race.ask, help: 'choices', out: isRight(given, race.right) ? 'right' : 'wrong', src: 'race' });
  }, [saves, race.phase, race.id, k, race.right]); // eslint-disable-line react-hooks/exhaustive-deps
  const team = mine?.[1];
  const head = (
    <header className="rp-head" style={team ? { ['--team' as string]: team.color } : undefined}>
      <span className="race-k">Flashcards race</span>
      {team ? <strong className="rp-team"><i aria-hidden="true" />Team {team.name}</strong> : <strong>{race.title}</strong>}
    </header>
  );
  if (!team) {
    return <section className="race-phone" aria-label="Flashcards race">{head}<p className="rp-big">The race has started.</p><p className="hint">You’ll be in a team in a moment.</p></section>;
  }
  if (race.phase === 'lobby') {
    return <section className="race-phone" aria-label="Flashcards race">{head}<p className="rp-big">You’re in team {team.name}.</p><p className="hint">{race.who === 'team' ? 'Sit with your team. One of you answers for the team.' : 'Wait for the first question. Then choose the answer here.'}</p></section>;
  }
  if (race.phase === 'end') {
    const place = standing(race).find((o) => o.id === mine![0])?.place ?? 0;
    return <section className="race-phone" aria-label="Flashcards race">{head}<p className="rp-big">Your team came {placeLabel(place)}.</p><p className="hint">Well done. Look at the board for the results.</p></section>;
  }
  if (!q) return null;
  const reveal = race.phase === 'reveal';
  const ok = reveal && !!answer && isRight(answer, race.right ?? '');
  return (
    <section className="race-phone" aria-label="Flashcards race">
      {head}
      <p className="race-n">Question {race.i + 1} of {race.qs.length}</p>
      {q.pic && <img className="race-pic" src={q.pic} alt="" />}
      <p className="rp-big">{q.prompt || 'What’s in the picture?'}</p>
      <div className="rp-opts" role="group" aria-label="Choose the answer">
        {q.options.map((o, n) => (
          <button key={o} type="button" className={'rp-opt' + (answer === o ? ' on' : '') + (reveal && isRight(o, race.right ?? '') ? ' ok' : '')} aria-pressed={answer === o} disabled={!!answer || reveal} onClick={() => void sendRaceAnswer(classId, uid, learnerId, race.i, o)}>
            <i>{'abcd'[n]}</i>{o}
          </button>
        ))}
      </div>
      <p className={'rp-say' + (reveal ? (ok ? ' ok' : ' no') : '')} role="status">
        {!reveal ? (answer ? (given ? 'Your answer is in. Wait for the others.' : 'Your team has answered.') : 'Choose the answer.')
          : ok ? 'Right.' : answer ? `Not this time. The answer is ${quotedEnd(race.right ?? '')}` : `No answer this time. The answer is ${quotedEnd(race.right ?? '')}`}
      </p>
    </section>
  );
}
