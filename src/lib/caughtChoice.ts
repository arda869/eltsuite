import { tr } from './terms';

// “Learners can mark what they didn’t catch”: a setting of each recording in a task. It is off until a teacher turns it
// on, and a new recording starts with what this teacher chose last, on this device.

export const caughtLabel = () => tr('Learners can mark what they didn’t catch');
const KEY = 'll.caught';
/** Said with the switch. */
export const caughtTip = () => tr('When you play the recording to the class, or a recording has a number of plays, learners get a button: “I didn’t catch that”. You see what they mark. Never in an exam.');
export const lastCaught = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const keepCaught = (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* for this one only */ } };
