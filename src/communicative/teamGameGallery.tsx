import type { ComponentType, ReactNode } from 'react';

// Add → Communicative: what back to the board, paired crossword and hangman do, and their small
// pictures, drawn with the gallery's own pieces.
export const GAME_ABOUT: Record<string, string> = {
  'activity-backToBoard': 'One learner sits with their back to the board and guesses. The class explains the word on the board without saying it. You score, skip and choose who guesses. The guesser’s phone never shows the word.',
  'activity-pairedCrossword': 'One crossword in two halves. Learner A has the across words and learner B the down words, and each explains theirs for their partner to write in. Each half stays private until you show both. Prints as separate A and B grids.',
  'activity-hangman': 'Guess the word letter by letter, with a clue and a set number of wrong guesses. Play as a class, in groups or on their own. As a whole class, learners suggest letters on their phones and you choose which one to play.',
};

type Pieces = {
  Box: ComponentType<{ label?: string; tone?: string; children?: ReactNode }>;
  Sent: ComponentType<{ children: ReactNode }>;
  Chip: ComponentType<{ children: ReactNode; on?: boolean; pen?: boolean }>;
};
export function gamePreviews({ Box, Sent, Chip }: Pieces): Record<string, () => ReactNode> {
  return {
    'activity-backToBoard': () => <span className="gl-two"><Box label="On the board"><Sent><b>umbrella</b></Sent></Box><span className="gl-col"><Chip on>Got it</Chip><Chip>Guesser: Sam</Chip></span></span>,
    'activity-pairedCrossword': () => <span className="gl-two"><Box label="A · across" tone="sky"><Sent>1 AIRPORT</Sent></Box><Box label="B · down" tone="sage"><Sent>2 TRAIN</Sent></Box></span>,
    'activity-hangman': () => <span className="gl-two"><Box label="Word 2 of 6"><Sent>A _ R _ O R T</Sent></Box><span className="gl-col"><Chip on>R</Chip><Chip pen>S</Chip></span></span>,
  };
}
