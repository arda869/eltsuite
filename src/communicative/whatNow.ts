// What a learner does now, in one or two short sentences, for the card beside every activity.
// Learner-facing: short words, nothing a B1 learner would stumble on.
import type { ActivityConfig } from './model';
import type { ActivityState } from './state';
import { allHandedIn } from './pairActivities';

const RUNNING: Partial<Record<ActivityConfig['kind'], string>> = {
  spot: 'Don’t show your picture. Describe it and find the differences. Tap each one you find.',
  compareAccounts: 'Answer on your own. Your partner can’t see your answers until you both hand in.',
  pairedCrossword: 'Ask your partner about the words you don’t have. Explain your words without saying them.',
  dominoes: 'Join the cards so each one matches the next.',
  memory: 'Turn over two cards. Keep them if they match.',
  snap: 'Take turns to turn over a card. Call Snap when two cards match.',
  tiles: 'Move the tiles to make the answer.',
  strips: 'Put the strips in order. Then check.',
  bingo: 'Listen. Mark each square you hear.',
  findPartner: 'Ask your classmates. Find the person whose card goes with yours.',
  survey: 'Choose your answer to each question. Then look at the class results.',
  findSomeone: 'Ask a different person each question. Write their name.',
  opinion: 'Choose where you stand. Be ready to say why.',
  ranking: 'Put them in order. Agree with your group.',
  guessChart: 'Guess your partner’s answers. Then ask and check.',
  languageMaze: 'Find the way through. Choose the next correct square.',
  logicGrid: 'Read the clues and fill in the grid.',
  formFill: 'Read the form and fill it in.',
  passWrite: 'Write your part. Then pass it on.',
  goFish: 'Ask one person for something you need. Get all four that go together to win.',
  ships: 'Choose a square. Say its full sentence to fire.',
  secretPicture: 'Say your next point. Mark what you hear. Guess their picture.',
  counters: 'Take turns. Move a counter and say the words on its new space.',
  sealedBids: 'Decide on your own. Then see what the others chose.',
  backToBoard: 'One of you can’t see the word. The others explain it without saying it.',
  hangman: 'Guess the word, one letter at a time.',
  caseConference: 'Read your notes. Then decide together with your group.',
};

// Sealed bids: the steps round each sentence.
const STEP: Record<string, string> = {
  ready: 'Read the sentence. Wait for your teacher to open the bidding.',
  closed: 'Bidding has closed. Wait to see the bids.',
  revealed: 'See who bought the sentence, and if it was correct.',
};

export function whatNow(c: ActivityConfig, s: ActivityState, selfId: string, teacher = false): { kicker: string; text: string } {
  if (s.phase === 'ended' && c.settings.playTeams) return { kicker: 'Finished', text: 'The game has ended. Well done, everyone.' };
  const plays = s.people.some(p => p.id === selfId && p.teacher); // a teacher who plays waits for nobody
  if (s.phase === 'ended') return { kicker: 'Finished', text: plays ? 'Well done.' : 'Well done. Wait for your teacher.' };
  if (s.phase === 'revealed') return { kicker: 'Together', text: c.kind === 'spot' ? 'Look at both pictures together. Did you find every difference?' : 'Look at the answers together.' };
  // Teams at the class board: the same words for the teacher's screen, which the class reads, and for a learner looking on.
  if (c.settings.playTeams) {
    const team = s.people[s.turn % Math.max(1, s.people.length)]?.name ?? 'The team';
    return { kicker: teacher ? 'Now' : 'What to do', text: c.kind === 'taboo' ? `One of ${team} turns away from the board and guesses. The others explain the word at the top. Don’t say the words under it.`
      : c.kind === 'snap' ? 'Watch the cards. Call Snap when two cards match. The first team wins the pile.' : c.kind === 'dominoes' ? 'Take turns. Choose a tile that matches one end.' : teacher ? RUNNING[c.kind] ?? 'Take turns.' : 'Look at the board. Help your team.' };
  }
  if (teacher) return { kicker: 'Now', text: c.kind === 'guessChart' && s.round === 0 ? 'Learners write their answers. Then swap the charts.' : RUNNING[c.kind] ?? 'Your learners are working.' };
  const kicker = 'What to do';
  if (c.kind === 'cue') return { kicker, text: s.completed?.includes(selfId) ? 'You’ve finished.' : 'Read your card. Then start talking.' };
  if (c.kind === 'taboo') { const mine = s.people[s.turn % Math.max(1, s.people.length)]?.id === selfId; return { kicker, text: mine ? 'Explain the word at the top. Don’t say the words under it.' : 'Listen and guess the word.' }; }
  // Guess my answers has two stages: everyone writes, then the charts are swapped and partners guess.
  if (c.kind === 'guessChart') return { kicker, text: s.round === 0 ? 'Write a short answer on each piece of paper. Don’t show your partner yet.' : 'What do you think each answer means? Guess, then ask your partner.' };
  const done = !!s.completed?.includes(selfId);
  // Compare accounts: write alone, wait, then read the two side by side.
  if (c.kind === 'compareAccounts') {
    const together = allHandedIn(s) || s.people.some(p => p.id !== selfId && s.answers?.[p.id]);
    return { kicker, text: together ? 'Read both accounts. Find the differences and discuss them.' : done ? 'You’ve handed in. Wait for your partner.' : RUNNING.compareAccounts! };
  }
  if (c.kind === 'pairedCrossword' && done) return { kicker, text: 'You’ve finished. Help your partner with their words.' };
  if (c.kind === 'passWrite' && s.passed?.includes(selfId)) return { kicker, text: 'You’ve passed it on. Wait for the next story.' };
  if (c.kind === 'sealedBids' && s.auction && s.auction.step !== 'open') return { kicker, text: STEP[s.auction.step] ?? RUNNING.sealedBids! };
  // In teams, the team makes one bid between them.
  if (c.kind === 'sealedBids' && s.people.some(p => p.id === selfId && p.teamId)) return { kicker, text: 'Agree on a bid with your team. Then see what the other teams bid.' };
  if (done && ['survey', 'findSomeone', 'formFill', 'logicGrid', 'languageMaze'].includes(c.kind)) return { kicker, text: plays ? 'You’ve finished.' : 'You’ve finished. Wait for your teacher.' };
  if (c.kind === 'dominoes' && c.settings.dominoPlay === 'hands') return { kicker, text: 'Take turns. Add a card that matches one end.' };
  return { kicker, text: RUNNING[c.kind] ?? 'Work with your group.' };
}
