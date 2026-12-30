import { hasActivityKey, plainText, type ActivityConfig } from './model';
import type { ActivityState } from './state';
import { pairResult } from './pairActivities';
import { calledCards, rightGuesses } from './sameCard';
import { linesBy, passLines } from './passWrite';
import { counterTarget, counterWay, counterWin } from './counters';
import { fishSets, seatOf } from './goFish';
import { sameWords, saidBy } from './gridgame/game';
import { cellAt, sentenceAt } from './gridgame/sentences';
import { tileGrid, tilePairsNeeded } from './tiles';

export type ActivityResult = { status: 'finished' | 'playing' | 'notStarted'; done: number; total: number; correct: boolean | null; details: { label: string; value: string; correct?: boolean }[] };

// Teacher progress comes from saved activity state, never from a simulated percentage.
export function activityResult(c: ActivityConfig, s: ActivityState, person: string): ActivityResult {
  let done = 0, total = c.items.length || 1, finished = !!s.completed?.includes(person), correct: boolean | null = null;
  const details: ActivityResult['details'] = [], answers = s.answers[person] ?? {}, check = s.responseChecks?.[person];
  const title = (id: string | undefined) => { const item = c.items.find(i => i.id === id); return item?.title || plainText(item?.content) || item?.picture?.alt || 'Item'; };
  switch (c.kind) {
    case 'board':
      total = Math.max(1, c.items.length - 1); done = s.positions[person] ?? 0; finished = done === total;
      details.push({ label: 'Position', value: `Square ${done + 1}: ${title(c.items[done]?.id)}` }); break;
    case 'bingo': {
      total = (s.cards[person] ?? []).filter(id => id !== '__free__').length || (c.settings.gridSize ?? 4) ** 2; done = s.marked[person]?.length ?? 0;
      finished = !!s.claims[person]?.valid; correct = s.claims[person] ? s.claims[person].valid : null;
      const called = calledCards(c, s.called);
      (s.marked[person] ?? []).forEach(id => details.push({ label: title(id), value: called.includes(id) ? 'Marked and called' : 'Marked, not called', correct: called.includes(id) })); break;
    }
    case 'memory':
      done = s.taken ? Object.values(s.taken).filter(id => id === person).length / 2 : Object.values(s.won).filter(id => id === person).length; finished = Object.keys(s.won).length === c.items.length || s.phase === 'ended';
      Object.entries(s.won).filter(([, id]) => id === person).forEach(([id]) => details.push({ label: title(id), value: c.items.find(i => i.id === id)?.match || 'Matching picture', correct: true })); break;
    case 'strips': case 'ranking':
      total = 1; done = c.kind === 'ranking' ? Number(s.agreed.includes(person)) : Number(s.checked); finished = c.kind === 'ranking' ? s.agreed.includes(person) : s.correct === true;
      correct = c.kind === 'strips' && s.checked ? s.correct : null; s.order.forEach((id, n) => details.push({ label: String(n + 1), value: title(id) })); break;
    case 'dominoes': {
      const own = s.lines?.[person] ?? s.line ?? s.order; done = s.hands ? c.items.length - (s.hands[person]?.length ?? c.items.length) : s.checked ? c.items.length : 0;
      finished = !!s.finished?.includes(person) || s.correct === true; correct = s.checked ? s.correct : null;
      own.forEach((id, n) => details.push({ label: String(n + 1), value: title(id) })); break;
    }
    case 'cue':
      total = 1; done = Number(finished); (s.assignments[person] ?? []).forEach(id => details.push({ label: 'Assigned card', value: title(id) })); break;
    case 'survey': case 'findSomeone': case 'formFill':
      done = c.items.filter(item => !!answers[item.id]?.trim() && answers[item.id] !== '[]').length;
      if (c.kind !== 'formFill') finished = done === total;
      for (const item of c.items) {
        const value = answers[item.id]; if (!value) continue;
        let shown = c.kind === 'findSomeone' ? s.people.find(p => p.id === value)?.name ?? 'Classmate' : value;
        if (c.kind === 'formFill' && item.fieldKind === 'tick') try { shown = JSON.parse(value).join(', '); } catch { /* Keep saved text readable. */ }
        details.push({ label: title(item.id), value: shown + (s.details[person]?.[item.id] ? ` · ${s.details[person][item.id]}` : ''), ...(check?.fields[item.id] !== undefined ? { correct: check.fields[item.id] } : {}) });
      }
      if (s.summaries?.[person]) details.push({ label: 'Summary', value: s.summaries[person] }); break;
    case 'opinion':
      total = 1; done = Number(!!s.opinions[person]); finished = !!done;
      if (s.opinions[person]) details.push({ label: 'Position', value: `${s.opinions[person].value}%${s.opinions[person].reason ? ` · ${s.opinions[person].reason}` : ''}` }); break;
    case 'spot':
      total = c.settings.differences?.length || 1; done = s.found[person]?.length ?? 0; finished = done === total;
      Object.entries(s.foundPoints?.[person] ?? {}).forEach(([id, point], n) => details.push({ label: `Mark ${n + 1}`, value: `${Math.round(point.x)}% across, ${Math.round(point.y)}% down`, correct: !!s.found[person]?.includes(id) })); break;
    case 'guessChart': {
      const right = rightGuesses(s.answers[s.assignments[person]?.[0]], s.details[person]);
      total = c.items.length * 2; done = Object.values(answers).filter(Boolean).length + Object.values(s.details[person] ?? {}).filter(Boolean).length; finished = done === total;
      for (const item of c.items) { if (answers[item.id]) details.push({ label: title(item.id), value: answers[item.id] }); const guess = s.details[person]?.[item.id]; if (guess) details.push({ label: `Guess: ${title(item.id)}`, value: title(guess), correct: right.has(item.id) }); } break;
    }
    case 'languageMaze':
      total = c.settings.mazePath?.length || c.items.length; done = s.paths?.[person]?.length ?? 0;
      (s.paths?.[person] ?? []).forEach((id, n) => details.push({ label: `Step ${n + 1}`, value: title(id), correct: true })); break;
    case 'logicGrid':
      // One match in each row is the work; crosses are the learner's own notes.
      total = c.settings.logicRows?.length || 1; done = Object.values(s.logicMarks?.[person] ?? {}).filter(mark => mark === 'yes').length;
      Object.entries(s.logicMarks?.[person] ?? {}).forEach(([id, mark]) => { const [r, k] = id.split(':').map(Number); details.push({ label: `${c.settings.logicRows?.[r]} · ${c.settings.logicColumns?.[k]}`, value: mark === 'yes' ? 'Yes' : 'No', ...(check?.fields[id] !== undefined ? { correct: check.fields[id] } : {}) }); }); break;
    case 'taboo':
      total = c.items.length; done = s.cardIndex; finished = s.phase === 'ended'; details.push({ label: 'Score', value: String(s.scores[s.people.find(p => p.id === person)?.teamId ?? person] ?? 0) }); break;
    case 'speaking':
      total = 1; done = Number(finished); details.push({ label: 'Timer', value: 'Each device runs its own timer.' }); break;
    case 'passWrite': {
      // Every line keeps its writer: the teacher sees each learner's lines, story by story.
      const mine = linesBy(s, person);
      total = passLines(c); done = mine.length; finished = finished || s.round >= total;
      mine.forEach(({ story, n }) => details.push({ label: `${story.id.replace('story-', 'Story ')} · line ${n + 1}`, value: story.lines[n].text })); break;
    }
    case 'tiles': {
      const { rows, cols } = tileGrid(c), checks = Object.values(s.tileChecks ?? {});
      total = tilePairsNeeded(rows, cols); done = checks.filter(Boolean).length; finished = s.correct === true; correct = s.checked ? s.correct : null;
      if (s.checked) details.push({ label: 'Matching edges', value: `${done} of ${total}`, correct: s.correct === true }); break;
    }
    case 'snap': {
      // Cards won, and wrong calls. Snap has no right answer to mark, only a game to finish.
      const turned = s.snapTurned ?? 0; total = Math.max(1, turned + (s.snapLeft ?? 0)); done = turned; finished = s.phase === 'ended' || s.phase === 'revealed';
      details.push({ label: 'Cards won', value: String(s.scores[s.people.find(p => p.id === person)?.teamId ?? person] ?? 0) });
      if (s.snapWrong?.[person]) details.push({ label: 'Wrong calls', value: String(s.snapWrong[person]) }); break;
    }
    case 'goFish': {
      // Rounds won, and how close the hand is to a whole set. There is nothing to mark.
      const f = s.fish, seat = seatOf(f, person), hand = (seat && f?.hands[seat.id]) || [];
      const best = Math.max(0, ...fishSets(c.items.filter(i => hand.includes(i.id))).map(x => x.cards.length));
      total = 4; done = f?.winner && f.winner === seat?.id ? 4 : best; finished = s.phase === 'ended' || s.phase === 'revealed';
      details.push({ label: 'Rounds won', value: String(f?.wins[person] ?? 0) }); break;
    }
    case 'ships': case 'secretPicture': {
      // Sentences said, and the ones to practise again. There is nothing to mark.
      const x = saidBy(s.grid, person), w = sameWords(c), spoken = (cell: string) => sentenceAt(w, ...cellAt(cell));
      done = x.said; total = Math.max(done, 1); finished = s.phase === 'ended' || s.phase === 'revealed' || s.grid?.step === 'won';
      details.push({ label: c.kind === 'ships' ? 'Sentences said' : 'Points said or marked', value: String(x.said) }, { label: 'Right first time', value: String(x.first) });
      if (c.kind === 'ships') details.push({ label: 'Hits', value: String(x.hits) });
      if (x.again.length) details.push({ label: 'To practise again', value: x.again.slice(0, 12).map(y => spoken(y.cell) + (y.said.length ? ` (said “${y.said[y.said.length - 1]}”)` : '')).join(' · ') }); break;
    }
    case 'counters': {
      const moves = s.scores[s.people.find(p => p.id === person)?.teamId ?? person] ?? 0;
      total = 1; done = Number(s.counterWinner === person); finished = s.phase === 'ended';
      details.push({ label: 'Accepted moves', value: String(moves) });
      if (s.counterWinner) details.push({ label: 'Winner', value: s.people.find(p => p.id === s.counterWinner)?.name ?? 'A player', correct: s.counterWinner === person }); break;
    }
    default: { const r = pairResult(c, s, person, title); done = r.done; total = r.total; finished = r.finished; correct = r.correct; details.push(...r.details); }
  }
  if (check) correct = check.correct;
  if (!hasActivityKey(c)) correct = null;
  const started = done > 0 || (s.actorRevisions?.[person] ?? 0) > 0 || ['memory', 'taboo', 'board'].includes(c.kind) && s.phase === 'running' && s.people[s.turn]?.id === person;
  return { status: finished ? 'finished' : started ? 'playing' : 'notStarted', done: Math.min(total, done), total, correct, details };
}

/** A team's place in the game (playTeams.ts): what its row in the pane says, and how full its bar is. */
export function teamProgress(c: ActivityConfig, s: ActivityState, team: string): { value: string; share: number } {
  const score = (c.kind === 'backToBoard' ? s.board?.scores : s.scores)?.[team] ?? 0, at = (value: string | number, share: number) => ({ value: String(value), share: Math.max(0, Math.min(1, share || 0)) });
  switch (c.kind) {
    case 'board': { const done = s.positions[team] ?? 0; return at(done + 1, done / Math.max(1, c.items.length - 1)); }
    case 'snap': return at(score, score / Math.max(1, (s.snapTurned ?? 0) + (s.snapLeft ?? 0)));
    case 'dominoes': { const left = s.hands?.[team]?.length ?? 0, dealt = Math.ceil((c.items.length - 1) / Math.max(1, s.people.length)); return at(left ? `${left} left` : 'Done', 1 - left / Math.max(1, dealt)); }
    case 'counters': return at(score, s.counterWinner === team ? 1 : counterWin(c) === 'points' ? score / counterTarget(c) : counterWay(c, s, team));
    default: return at(score, score / Math.max(1, c.items.length)); // a point for each word, or each pair
  }
}

export function activityProgress(c: ActivityConfig, s: ActivityState): number {
  const results = s.people.filter(p => !p.teacher).map(p => activityResult(c, s, p.id));
  return Math.round(100 * results.reduce((sum, r) => sum + (r.status === 'finished' ? 1 : r.done / Math.max(1, r.total)), 0) / Math.max(1, results.length));
}
