// A device on the desk of “As a learner”: a page of ours, whole, with the desk for its database (device.html).
import { useStandIn, onDevice } from '../base/where';
import type { Line } from '../line';
import { alone } from './alone';
import { firestoreFor } from './firestore';
import { databaseFor } from './database';
import { restFor } from './rest';

type Frame = HTMLIFrameElement & { line?: Line; given?: () => void };
const frame = window.frameElement as Frame | null;
async function start(frame: Frame) {
  // The page may be here before the desk has read the lesson.
  if (!frame.line) await new Promise<void>((go) => { frame.given = go; });
  const line = frame.line!;
  let theme: string | null = null;
  try { theme = localStorage.getItem('ll.theme'); } catch { /* blocked */ }
  alone(line, theme);
  useStandIn({ ...restFor(line), firestore: firestoreFor(line), database: databaseFor(line) });
  // A part of the app didn’t arrive: the desk opens this device again.
  try { await import('../../main'); } catch (e) { console.error(e); return line.say('cannot'); }
  line.say('ready');
}
if (onDevice && frame) void start(frame);
