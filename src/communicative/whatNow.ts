// What a learner does now, in one or two short sentences, for the card beside every activity.
// Learner-facing: short words, nothing a B1 learner would stumble on.
import type { ActivityConfig } from './model';
import type { ActivityState } from './state';

const RUNNING: Partial<Record<ActivityConfig['kind'], string>> = {
  spot: 'Don’t show your picture. Describe it and find the differences. Tap each one you find.',
  compareAccounts: 'Answer on your own. Your partner can’t see your answers until you both hand in.',
  pairedCrossword: 'Ask your partner about the words you don’t have. Explain your words without saying them.',
  dominoes: 'Join the cards so each one matches the next.',
  memory: 'Turn over two cards. Keep them if they match.',
  snap: 'Put the cards that go together in one group.',
  tiles: 'Move the tiles to make the answer.',
  strips: 'Put the strips in order. Then check.',
  bingo: 'Listen. Mark each square you hear.',
  findPartner: 'Ask your classmates. Find the person whose card goes with yours.',
  survey: 'Ask your classmates and choose their answers.',
  findSomeone: 'Ask a different person each question. Write their name.',
  opinion: 'Choose where you stand. Be ready to say why.',
  ranking: 'Put them in order. Agree with your group.',
  guessChart: 'Guess your partner’s answers. Then ask and check.',
  languageMaze: 'Find the way through. Choose the next correct square.',
  logicGrid: 'Read the clues and fill in the grid.',
  formFill: 'Ask your partner and fill in the form.',
  passWrite: 'Write your part. Then pass it on.',
  counters: 'Take turns. Cover a square when your answer is right.',
  sealedBids: 'Decide on your own. Then see what the others chose.',
  backToBoard: 'One of you can’t see the word. The others explain it without saying it.',
  hangman: 'Guess the word, one letter at a time.',
  caseConference: 'Read your notes. Then agree what to do with your group.',
};

export function whatNow(c: ActivityConfig, s: ActivityState, selfId: string, teacher = false): { kicker: string; text: string } {
  if (s.phase === 'ended') return { kicker: 'Finished', text: 'Well done. Wait for your teacher.' };
  if (s.phase === 'revealed') return { kicker: 'Together', text: c.kind === 'spot' ? 'Look at both pictures together. Did you find every difference?' : 'Look at the answers together.' };
  if (teacher) return { kicker: 'Now', text: RUNNING[c.kind] ?? 'Your learners are working.' };
  const kicker = 'What to do';
  if (c.kind === 'cue') return { kicker, text: s.completed?.includes(selfId) ? 'You’ve finished.' : 'Read your card. Then start talking.' };
  if (c.kind === 'taboo') { const mine = s.people[s.turn % Math.max(1, s.people.length)]?.id === selfId; return { kicker, text: mine ? 'Explain the word at the top. Don’t say the words under it.' : 'Listen and guess the word.' }; }
  if (c.kind === 'dominoes' && c.settings.dominoPlay === 'hands') return { kicker, text: 'Take turns. Add a card that matches one end.' };
  return { kicker, text: RUNNING[c.kind] ?? 'Work with your group.' };
}
