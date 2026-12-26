import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';

export type Verdict = 'ok' | 'refused' | 'again';
type Ask = { key: string; update: string; client: number } | { key: string; start: string };

/** Somebody who can only suggest doesn't write in the shared text: what they did is checked and saved for them (functions/collab/suggest.js). */
const ask = async (data: Ask): Promise<Verdict> => (await httpsCallable<Ask, { status: Verdict }>(getFunctions(app, 'us-central1'), 'saveSuggestions', { timeout: 30_000 })(data)).data.status;
const at = (key: string) => key.replace(/[.#$[\]]/g, '_');
export const saveSuggestions = (key: string, update: string, client: number) => ask({ key: at(key), update, client });
/** The first text of a document nobody has written in yet: a lesson's starting text, and the size its words start at. */
export const startDocument = (key: string, classId: string) => ask({ key: at(key), start: classId }).catch(() => 'again' as const);
