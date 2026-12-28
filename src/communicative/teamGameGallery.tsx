import type { ComponentType, ReactNode } from 'react';

// Add → Communicative: what back to the board and paired crossword do, and their small
// pictures, drawn with the gallery's own pieces.
export const GAME_ABOUT: Record<string, string> = {
  'activity-backToBoard': 'One learner sits with their back to the board and guesses. The class explains the word on the board without saying it. You keep the score, skip words and choose the guesser. The guesser’s phone never shows the word.',
  'activity-pairedCrossword': 'One crossword in two halves. Learner A has the across words and learner B has the down words. Each explains their words for their partner to write in. Neither sees the other half until you show both. The crossword prints as separate A and B grids.',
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
  };
}
