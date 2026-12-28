import type { ComponentType, ReactNode } from 'react';
import { PAIR_KINDS } from './pairModel';
import { GAME_ABOUT, gamePreviews } from './teamGameGallery';

// Add → Communicative: what sealed bids, compare two accounts and find your partner do,
// and their small pictures, drawn with the gallery's own pieces.
export const PAIR_GALLERY_KEYS = PAIR_KINDS.map(kind => `activity-${kind}`);

export const PAIR_ABOUT: Record<string, string> = {
  'activity-sealedBids': 'Teams bid in secret for sentences they think are correct. You close the bidding and show every bid at once. The highest bid buys the sentence. If two teams bid the same, the first bid wins. Each correct sentence earns a star.',
  'activity-compareAccounts': 'Partners answer the same questions separately. When they’ve both handed in, they see their accounts side by side, with the differences marked.',
  'activity-findPartner': 'Each learner gets half of a pair on their own screen and walks around to find the other half. Both learners have to choose each other. They can cancel a wrong match. This activity works best in a classroom with space to move around.',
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
    ...gamePreviews({ Box, Sent, Chip }),
  };
}
