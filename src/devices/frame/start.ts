// A device on the desk of “As a learner”: a page of ours, whole, with the desk for its database (device.html).
import { useStandIn, onDevice } from '../base/where';
import type { Line } from '../line';
import { alone } from './alone';
import { firestoreFor } from './firestore';
import { databaseFor } from './database';
import { restFor } from './rest';

type Frame = HTMLIFrameElement & { line?: Line; given?: () => void };
const frame = window.frameElement as Frame | null;
/** The app’s files, unless they stop coming: a request that is never answered says nothing itself. */
const QUIET = 25; // seconds with no file at all
function arrives<T>(files: Promise<T>): Promise<T> {
  performance.setResourceTimingBufferSize(5000);
  return new Promise((yes, no) => {
    let had = 0, quiet = 0;
    const look = setInterval(() => {
      const now = performance.getEntriesByType('resource').length;
      quiet = now === had ? quiet + 1 : 0; had = now;
      if (quiet >= QUIET) { clearInterval(look); no(new Error('The files of this device stopped coming.')); }
    }, 1000);
    files.finally(() => clearInterval(look)).then(yes, no);
  });
}
async function start(frame: Frame) {
  // The page may be here before the desk has read the lesson.
  if (!frame.line) await new Promise<void>((go) => { frame.given = go; });
  const line = frame.line!;
  let theme: string | null = null;
  try { theme = localStorage.getItem('ll.theme'); } catch { /* blocked */ }
  alone(line, theme);
  useStandIn({ ...restFor(line), firestore: firestoreFor(line), database: databaseFor(line) });
  // A part of the app didn’t arrive: the desk opens this device again.
  try { await arrives(import('../../main')); } catch (e) { console.error(e); return line.say('cannot'); }
  line.say('ready');
}
if (onDevice && frame) void start(frame);
