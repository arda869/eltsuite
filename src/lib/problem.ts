import { getFunctions, httpsCallable } from 'firebase/functions';
import { placeAt } from '../../functions/errors/clean.js';
import { app } from './firebase';
import { browserOf, lastFault } from './faults';

// Report a problem, for teachers (functions/problems). The window (components/ProblemWindow.tsx) shows exactly what goes.
declare const __BUILD__: string;
let show: (() => void) | null = null;
export const openProblem = () => show?.();
export const onProblem = (fn: (() => void) | null) => { show = fn; };

export type ProblemFacts = { place: string; at: number; browser: string; screen: string; build: number; error: string };
export const problemFacts = async (): Promise<ProblemFacts> => ({
  place: placeAt(window.location.pathname), at: Date.now(), browser: browserOf(navigator.userAgent, navigator.maxTouchPoints),
  screen: `${window.screen.width} × ${window.screen.height}`, build: Number(__BUILD__) || 0, error: await lastFault(),
});
/** The time isn't sent: our server writes its own. */
export const sendProblem = (text: string, { at: _at, ...facts }: ProblemFacts) => // eslint-disable-line @typescript-eslint/no-unused-vars
  httpsCallable(getFunctions(app, 'us-central1'), 'reportProblem', { timeout: 30_000 })({ text, ...facts });
/** An error's reference, short enough to read out. */
export const shortRef = (id: string) => id.slice(0, 8);
