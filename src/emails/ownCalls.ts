import { getFunctions, httpsCallable } from 'firebase/functions';
import type { OwnEmail } from '../../functions/emails/own-def.js';
import { app } from '../lib/firebase';

// What the list and the page of the owner's own emails share.
export const own = <T,>(data: object) => httpsCallable<object, T>(getFunctions(app, 'us-central1'), 'ownEmails')(data).then((r) => r.data);
export const saidBy = (e: unknown, other: string) => (/^functions\/(aborted|invalid-argument|failed-precondition|resource-exhausted|permission-denied|not-found|unavailable)$/.test((e as { code?: string }).code ?? '') && !/^(internal|unavailable|not-found)$/i.test((e as Error).message) ? (e as Error).message : other);
export const STATE: Record<OwnEmail['state'], string> = { off: 'Not started', on: 'On', paused: 'Paused', stopped: 'Stopped', done: 'Finished', deleting: 'Being deleted' };
