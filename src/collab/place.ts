import { ref } from 'firebase/database';
import { rtdb } from '../lib/firebase';

// Where a shared document is kept. On its own, so that a page that only looks one up doesn't bring the shared text with it.
// A page of a class notebook (src/notebook) is kept in a place of its own, with the class's own rules.
const placeOf = (key: string) => (key.startsWith('notebookPages/') ? key : `collab/${key.replace(/[.#$[\]]/g, '_')}`);
export const collabRef = (key: string, sub = '') => ref(rtdb, `${placeOf(key)}${sub ? '/' + sub : ''}`);
