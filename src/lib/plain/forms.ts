import { cardForms } from './formsCards';
import { boxForms } from './formsBoxes';
import { questionForms } from './formsQuestions';
import { wordForms } from './formsWords';
import { shownForms } from './formsShown';
import { taskForms } from './formsTask';
import { nameKey } from './syntax';
import type { Attrs, Form, Node } from './types';

// Every element a teacher can add, with its everyday name and how it is written. The names are the ones in the
// Add window. Reading, writing, the notes, the guide for an AI chat and the tests all follow this list.

export const FORMS: Form[] = [...questionForms, ...cardForms, ...boxForms, ...shownForms, ...wordForms, ...taskForms];

/** Every name and what it means. The first form to claim a name keeps it. */
export const ALL_NAMES = new Map<string, Form>();
for (const f of FORMS) if (!ALL_NAMES.has(nameKey(f.n))) ALL_NAMES.set(nameKey(f.n), f);
for (const f of FORMS) for (const n of f.also ?? []) if (!ALL_NAMES.has(nameKey(n))) ALL_NAMES.set(nameKey(n), f);

export const formOf = (name: string): Form | undefined => { const key = nameKey(name); return ALL_NAMES.get(key) ?? ALL_NAMES.get(key.replace(/^(?:a|an|the) /, '')) ?? (key.length > 4 ? ALL_NAMES.get(key.replace(/s$/, '')) : undefined); };

const BY_TYPE = new Map<string, Form[]>();
for (const f of FORMS) BY_TYPE.set(f.type, [...(BY_TYPE.get(f.type) ?? []), f]);
export const formFor = (node: Node): Form | undefined => BY_TYPE.get(node.type ?? '')?.find((f) => !f.is || f.is((node.attrs ?? {}) as Attrs, node));
