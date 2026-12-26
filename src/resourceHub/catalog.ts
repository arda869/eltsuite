import { packSvg, type PackArt } from '../lib/collectionHeader';

/** The Hub's collections. At launch there are two (the owner's choice, December 2026). */
export type HubCollectionId = 'upr' | 'otg' | 'ust';
export type HubActivityStatus = 'ready' | 'outline';

export interface HubPage {
  id: string;
  title: string;
  image: string;
  audience: 'learner' | 'teacher';
  part: 'lead-in' | 'practice-a' | 'practice-b' | 'practice-c' | 'produce' | 'notes' | 'answer-key';
}

export interface HubActivity {
  id: string;
  number: string;
  collectionId: HubCollectionId;
  title: string;
  kind: 'information-gap' | 'table' | 'cards' | 'board' | 'strips' | 'worksheet' | 'lesson';
  focus: string;
  level: string;
  interaction: string;
  minutes: number;
  summary: string;
  prep: 'No prep' | 'Print' | 'Print and cut';
  energy: 1 | 2 | 3;
  mode: 'Face-to-face and online' | 'Face-to-face only' | 'Online only';
  status: HubActivityStatus;
  publishedAt?: number;
  pages: HubPage[];
  supplementalImages?: { id: string; title: string; image: string; audience: 'learner' }[];
  notes: string[];
  worksheet: string[];
  tags: string[];
  editorSections?: import('./hubEditorData').HubEditorSection[];
  lessonStyle?: import('../lib/lessonStyle').LessonStyle;
  /** What learners can do by the end, as the editor wrote it in Publishing. */
  aim?: string;
  /** For teachers: what the activity is, and how to lead in to it. */
  description?: string;
  leadIn?: string;
  authoredParts?: { id: string; title: string; audience: 'learner' | 'teacher'; lines: string[] }[];
  /** Which kinds of class it suits, as an editor checked them. Missing: not checked yet. */
  suits?: import('./classFit').HubSuits | null;
  /** The published edition it came from (resourceHubPublished/{editionId}), for Adapt for my class. */
  editionId?: string;
  /** Which edition that is, to tell whether a saved page picture is still this one. */
  edition?: number;
}

export interface HubCollection {
  id: HubCollectionId;
  title: string;
  promise: string;
  cover: string;
  accent: string;
  paperAccent?: string;
  headerImage?: string;
  level: string;
  /** The collection's own header artwork (packSvg in src/lib/collectionHeader.ts) and the level colour it is drawn in. */
  art: PackArt;
  artLevel: string;
  plannedCount?: number;
  status: 'available' | 'coming-soon';
  visible?: boolean;
}

/** The header artwork as a picture, the same drawing as the top of the printed page. */
export const collectionArt = (collection: Pick<HubCollection, 'art' | 'artLevel'>, level = collection.artLevel) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(packSvg(collection.art, level));

const pack = (art: PackArt, artLevel: string) => ({ art, artLevel, cover: collectionArt({ art, artLevel }) });

export const HUB_COLLECTIONS: HubCollection[] = [
  { id: 'upr', title: 'Uncontrolled Practice', promise: 'Free speaking practice. Learners use the language their own way, with a real reason to talk.', ...pack('tangle', 'B1'), accent: '#529c9b', level: 'A1–B2', status: 'available' },
  { id: 'otg', title: 'Outside the gap', promise: 'Each task starts as a gap-fill. Then the answer leaves the gap and becomes a real conversation.', ...pack('breakout', 'B2'), accent: '#738dc0', level: 'A1–B2', status: 'available' },
  { id: 'ust', title: 'Decoding the Blur', promise: 'Complete listening lessons. Learners practise hearing the words that almost disappear in natural speech.', ...pack('dissolve', 'C1'), accent: '#a07bac', level: 'A1–B2', status: 'coming-soon' },
];

export const HUB_COLLECTION_IDS = HUB_COLLECTIONS.map(collection => collection.id);
export const isHubCollection = (id: unknown): id is HubCollectionId => HUB_COLLECTION_IDS.includes(id as HubCollectionId);
export const collectionFor = (id: string): HubCollection | undefined => HUB_COLLECTIONS.find(collection => collection.id === id);
