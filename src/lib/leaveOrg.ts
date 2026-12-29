import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';

// Out of an organisation, and out of its classes. The server does all of it (functions/orgs/leave-core.js), so nothing
// is left half done and no class stays open to somebody who has left.

type Someone = { uid: string; name: string; title?: string };
/** `owns`: they are its teacher, so somebody takes it over. `helpers`: its co-teachers from the organisation. */
export type LeavingClass = { id: string; name: string; level: string; status: 'active' | 'archived' | 'deleted'; learners: number; owns: boolean; helpers: Someone[] };
/** `others`: who could take a class. `alone`: nobody. `own`: classes of theirs that aren't the organisation's. `folders`: the names of the library folders they made, which stay theirs. */
export type LeavingPlan = { here: boolean; admin: boolean; usedBytes: number; classes: LeavingClass[]; others: Someone[]; alone: boolean; own: number; folders: string[] };
/** `needs`: classes that have no teacher now. `done` false: the last steps go on without the page. */
export type Left = { done: boolean; classes: number; needs: string[] };

const call = <T,>(data: object) => httpsCallable<object, T>(getFunctions(app, 'us-central1'), 'organisationTeacher', { timeout: 300_000 })(data).then((r) => r.data);

/** `also`: who else is leaving in the same go, so nobody is offered a class on their way out. */
export const planLeaving = (org: string, uid: string, also: string[] = []) => call<LeavingPlan>({ action: 'plan', org, uid, also });
export const leaveOrg = (d: { org: string; uid: string; also?: string[]; to?: string; invite?: string; give?: Record<string, string>; byName?: string }) => call<Left>({ action: 'leave', ...d });
export const giveClassTo = (org: string, classId: string, to: string, byName: string) => call<Left>({ action: 'give', org, classId, to, byName });

/** What the server said, when it is for the person to read. */
export const saidBy = (e: unknown) => {
  const { code = '', message = '' } = (e ?? {}) as { code?: string; message?: string };
  return /failed-precondition|permission-denied|not-found|resource-exhausted/.test(code) && /[.]$/.test(message) ? message : '';
};
