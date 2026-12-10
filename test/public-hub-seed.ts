// Published Resource Hub activities for the public pages (spec C2) in the mock app: “Expressing
// opinions” open to visitors and on the homepage, and three more with an account only.
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { publicCard } from '../src/resourceHub/hubPublicShelf';
import type { HubEditorSection, HubResourceEdition } from '../src/resourceHub/hubEditorData';
import { BOARD, GAP_A, GAP_B, PHRASES } from './public-shots-lesson.js';

const doc_ = (...lines: string[]) => ({ type: 'doc', content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });
const sec = (id: string, s: { title: string; instructions: string; content: unknown }, extra: Partial<HubEditorSection> = {}): HubEditorSection => ({ id, title: s.title, audience: 'learner', kind: 'task', instructions: s.instructions, content: s.content as HubEditorSection['content'], ...extra });
const notes = (id: string, ...lines: string[]): HubEditorSection => ({ id, title: 'Teacher notes', audience: 'teacher', kind: 'notes', instructions: '', content: doc_(...lines) as HubEditorSection['content'] });
const key = (id: string, ...lines: string[]): HubEditorSection => ({ id, title: 'Answer key', audience: 'teacher', kind: 'answer-key', instructions: '', content: doc_(...lines) as HubEditorSection['content'] });

const day = (d: number) => Date.UTC(2026, 11, d, 9);
const base = { collectionId: 'otp' as const, energy: 2 as const, revision: 2, edition: 2, publishedBy: 'teacher1' };
const EDITIONS: [HubResourceEdition, { openToVisitors?: boolean; onHomeAt?: number | null }][] = [
  [{ ...base, id: 'pub-opinions', resourceType: 'activity', number: '051', title: 'Expressing opinions', summary: 'Learn six phrases for giving an opinion, then use them in a board game and an information gap.', focus: 'Giving and responding to opinions', level: 'B1', minutes: 45, interaction: 'Pairs, Small groups', prep: 'Print', mode: 'Face-to-face and online', publishedAt: day(3),
    sections: [notes('n1', 'Lead in: ask two or three learners what they think about working from home.', 'Task 1: learners complete the phrases alone, then check in pairs.', 'Task 2: groups of three or four play the board game. Each answer needs a reason.', 'Task 3: pairs complete the table without showing their page.'), sec('s1', PHRASES), sec('s2', BOARD), sec('s3', GAP_A, { versionGroup: 'gap', versionLabel: 'Learner A' }), sec('s4', GAP_B, { versionGroup: 'gap', versionLabel: 'Learner B' }), key('k1', '1 opinion  2 think  3 agree  4 sure  5 point  6 agree')] }, { openToVisitors: true, onHomeAt: day(3) }],
  [{ ...base, id: 'pub-experience', resourceType: 'activity', number: '052', title: 'Have you ever…?', summary: 'Find a classmate who has done each thing, then ask one follow-up question.', focus: 'Present perfect for experience', level: 'A2–B1', minutes: 35, interaction: 'Whole class', prep: 'Print', mode: 'Face-to-face and online', publishedAt: day(1),
    sections: [sec('e1', { title: 'Find someone who…', instructions: 'Ask your classmates. Write a name for each one.', content: doc_('…has been to another country.', '…has met someone famous.', '…has eaten something unusual.', '…has lost something important.') }), key('ek', 'Answers will vary.')] }, { onHomeAt: day(1) }],
  [{ ...base, id: 'pub-plans', resourceType: 'activity', number: '053', title: 'Weekend plans', summary: 'Talk about plans and arrangements with going to and the present continuous.', focus: 'Future plans and arrangements', level: 'A2', minutes: 20, interaction: 'Pairs', prep: 'No prep', mode: 'Face-to-face and online', publishedAt: day(2),
    sections: [sec('w1', { title: 'My weekend', instructions: 'Complete the diary, then tell your partner.', content: doc_('On Saturday morning I’m…', 'In the afternoon I’m going to…', 'On Sunday I’m meeting…') }), key('wk', 'Answers will vary.')] }, { onHomeAt: day(2) }],
  [{ ...base, id: 'pub-debate', resourceType: 'activity', number: '054', title: 'Balloon debate', summary: 'Argue for a famous invention to stay in the balloon, and respond to the others.', focus: 'Persuading and conceding', level: 'C1', minutes: 50, interaction: 'Small groups', prep: 'Print and cut', mode: 'Face-to-face only', publishedAt: day(4),
    sections: [sec('b1', { title: 'Your invention', instructions: 'Read your card. Plan three strong reasons.', content: doc_('The printing press', 'The bicycle', 'The internet', 'Antibiotics') }), key('bk', 'Answers will vary.')] }, {}],
];

export async function seedPublicHub() {
  for (const [edition, flags] of EDITIONS) {
    await setDoc(doc(db, 'resourceHubPublished', edition.id), edition);
    await setDoc(doc(db, 'resourceHubPublic', edition.id), publicCard(edition, flags));
  }
  return EDITIONS.map(([e]) => e.id);
}
