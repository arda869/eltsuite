import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';

// Pictures from a teacher's phone to the import on their computer (functions/media/phone-pictures.js).
type Replies = {
  start: { id: string; code: string; lasts: number; sent: boolean };
  again: { sent: boolean };
  got: { ok: true };
  end: { ok: true };
  open: { title: string; left: number; sent: number; lasts: number };
  add: { left: number };
  done: { ok: true };
};
export const phoneCall = async <K extends keyof Replies>(action: K, data: Record<string, unknown>): Promise<Replies[K]> =>
  (await httpsCallable<Record<string, unknown>, Replies[K]>(getFunctions(app, 'us-central1'), 'phonePictures', { timeout: 60_000 })({ action, ...data })).data;
/** Why the server said no: 'ended', 'full', 'picture', 'large', 'sends'; '' when it couldn't be asked. */
export const whyNot = (e: unknown) => String((e as { details?: { why?: string } })?.details?.why ?? '');
