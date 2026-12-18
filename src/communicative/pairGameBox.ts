import type { PairKind } from './pairModel';
import { GAME_ART, GAME_BOXES } from './teamGameBox';

// Board 24's game boxes for sealed bids, compare two accounts, find your partner and case conference:
// the skill on the lid, the box colour and a cover drawing in the same 160 × 70 space as the others.
export const PAIR_GAME_BOXES: Record<PairKind, { skill: string; colour: string; art: PairKind }> = {
  sealedBids: { skill: 'Accuracy', colour: '#8a6a2f', art: 'sealedBids' },
  compareAccounts: { skill: 'Speaking', colour: '#4a6a8a', art: 'compareAccounts' },
  findPartner: { skill: 'Mingle', colour: '#3f7f7a', art: 'findPartner' },
  caseConference: { skill: 'Discussion', colour: '#7a4a3a', art: 'caseConference' },
  ...GAME_BOXES,
};

export const PAIR_ART: Record<PairKind, (c: string) => string> = {
  // Three sealed envelopes, one bid in each.
  sealedBids: c => [0, 1, 2].map(i => `<g transform="rotate(${-8 + i * 8} ${52 + i * 28} 36)"><rect x="${34 + i * 28}" y="20" width="38" height="28" rx="3" fill="${c}" opacity="${i === 1 ? 1 : .75}"/><path d="M${34 + i * 28} 21l19 14 19-14" fill="none" stroke="#0004" stroke-width="2"/><circle cx="${53 + i * 28}" cy="35" r="4.5" fill="#fff9"/></g>`).join(''),
  // Two accounts side by side, one line different.
  compareAccounts: c => [0, 1].map(i => `<rect x="${36 + i * 48}" y="8" width="40" height="54" rx="3" fill="${c}" opacity="${i ? .8 : 1}"/>${[0, 1, 2, 3].map(r => `<rect x="${42 + i * 48}" y="${16 + r * 11}" width="${r === 1 ? 20 : 28}" height="5" rx="1.5" fill="${r === 1 ? '#fffc' : '#fff5'}"/>`).join('')}`).join('') + `<path d="M64 29h24" stroke="${c}" stroke-width="2" stroke-dasharray="3 3"/>`,
  // Two halves of a pair, joined by a tick.
  findPartner: c => `<rect x="36" y="14" width="34" height="44" rx="4" fill="${c}" transform="rotate(-8 53 36)"/><rect x="90" y="14" width="34" height="44" rx="4" fill="${c}" opacity=".75" transform="rotate(8 107 36)"/><circle cx="80" cy="36" r="10" fill="${c}"/><path d="M75 36l4 4 7-8" fill="none" stroke="#fff" stroke-width="2.5"/>`,
  // The evidence file and the group around it.
  caseConference: c => `<path d="M50 14h22l5 6h33v36H50z" fill="${c}"/><rect x="58" y="26" width="44" height="5" rx="1.5" fill="#fff6"/><rect x="58" y="36" width="34" height="5" rx="1.5" fill="#fff6"/>${[0, 1, 2].map(i => `<circle cx="${62 + i * 18}" cy="60" r="5" fill="${c}" opacity="${.6 + i * .2}"/>`).join('')}`,
  ...GAME_ART,
};
