import type { ComponentType, ReactNode } from 'react';
import { PAIR_KINDS } from './pairModel';
import { GAME_ABOUT, gamePreviews } from './teamGameGallery';

// Add → Communicative: what sealed bids, compare two accounts, find your partner and case conference do,
// and their small pictures, drawn with the gallery's own pieces.
export const PAIR_GALLERY_KEYS = PAIR_KINDS.map(kind => `activity-${kind}`);

export const PAIR_ABOUT: Record<string, string> = {
  'activity-sealedBids': 'Teams bid in secret on sentences they think are correct. You close bidding and reveal every bid at once. The highest bid buys the sentence, a tie goes to the team that bid first, and each correct sentence bought earns a star.',
  'activity-compareAccounts': 'Partners answer the same questions on their own. When both have handed in, they see their accounts side by side, with the differences marked.',
  'activity-findPartner': 'Each learner gets half of a pair on their own screen and walks around to find the other half. A match counts when both choose each other, and a wrong match can be opened again. Best in a classroom, where learners can move around.',
  'activity-caseConference': 'Groups read the same evidence, and each learner sees only their own role. The group saves one decision with its reasons, and you see who agreed.',
  ...GAME_ABOUT,
};

type Pieces = {
  Box: ComponentType<{ label?: string; tone?: string; children?: ReactNode }>;
  Sent: ComponentType<{ children: ReactNode }>;
  Chip: ComponentType<{ children: ReactNode; on?: boolean; pen?: boolean }>;
};
export function pairPreviews({ Box, Sent, Chip }: Pieces): Record<string, () => ReactNode> {
  return {
    'activity-sealedBids': () => <span className="gl-two"><Box label="Sentence 3 of 8"><Sent>She’s lived here since 2019.</Sent></Box><span className="gl-col"><Chip on>Team A ✓</Chip><Chip>Team B …</Chip></span></span>,
    'activity-compareAccounts': () => <span className="gl-two"><Box label="A said" tone="sky"><Sent>At <b>seven</b>.</Sent><Sent>Pizza.</Sent></Box><Box label="B said" tone="sage"><Sent>At <b>eight</b>.</Sent><Sent>Pizza.</Sent></Box></span>,
    'activity-findPartner': () => <span className="gl-two"><Box label="Your card"><Sent>fall</Sent></Box><span className="gl-col"><Chip on>asleep ✓</Chip><Chip>Not a match</Chip></span></span>,
    'activity-caseConference': () => <span className="gl-two"><Box label="Evidence"><Sent>Three years in a café.</Sent></Box><Box label="Our decision" tone="sage"><Sent>Hire Maya</Sent><Sent>3 of 4 agree</Sent></Box></span>,
    ...gamePreviews({ Box, Sent, Chip }),
  };
}
