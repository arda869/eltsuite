import { useRef, useState } from 'react';
import { openMenuAt } from '../components/ContextMenu';
import { kindChoices } from '../components/LessonModeSwitch';
import { ask, tell } from '../lib/ask';
import { useAuth } from '../lib/auth';
import { lessonNeedsRoom } from '../lib/lessonRoom';
import type { LessonMode } from '../lib/lessonMode';
import { useOpenFile } from '../lib/openFile';
import type { MiniKind } from '../minigames/model';
import { withSamples } from '../minigames/samples';
import { TOOL, type ToolKind } from '../tools/model';
import { newSharedDoc } from '../lib/sharedDocs';
import { MAX_PDF, openPdf } from '../pdf/pdfData';
import type { MakeCard } from './MakeRow';
import { TemplatePage } from './Preview';
import { APP_COLOUR } from './catalogue';
import { makeFromTemplate } from './make';
import type { MakingApp, StartTemplate } from './types';

const THING: Record<MakingApp, string> = { lessons: 'lesson', collab: 'document', pdf: 'PDF', minigames: 'minigame', flashcards: 'set of cards', maps: 'map', charts: 'chart', talks: 'conversation', writing: 'writing task', pronunciation: 'practice' };
export const tooBig = (name: string) => `“${name}” is over 30 MB, the most a PDF here can be. Make it smaller first, for example by saving it with smaller pictures.`;
export const whyNot = (name: string, e: unknown) => (e instanceof Error && e.name === 'PasswordException' ? `“${name}” has a password. Save a copy without the password, then upload it.` : `We couldn’t open “${name}” as a PDF. Check that it opens on your device, then try again.`);
/** The button in More templates. */
export const makeLabel = (t: StartTemplate) => `Make this ${THING[t.app]}`;
/** A lesson asks its type first, as New lesson does. */
export const asksFirst = (t: StartTemplate) => t.app === 'lessons';

// Making a file from a start page: blank, from a template, or a PDF from the teacher's device. One at a
// time; `busy` says what is happening.
export function useMake() {
  const { user } = useAuth();
  const open = useOpenFile();
  const [busy, setBusy] = useState('');
  const making = useRef(false);
  const run = async (doing: string, failed: string, make: (owner: { uid: string; name: string }) => Promise<string>) => {
    if (!user || making.current) return false;
    making.current = true;
    setBusy(doing);
    try {
      open(`/doc/${await make({ uid: user.uid, name: user.displayName || 'Teacher' })}`);
      return true;
    } catch (e) {
      void tell(e instanceof Error && e.cause === 'say' ? e.message : failed);
      return false;
    } finally {
      making.current = false;
      setBusy('');
    }
  };
  const failed = (thing: string) => `We couldn’t make the ${thing} just now. Check your connection and try again.`;
  const chooseType = (el: HTMLElement, then: (m: LessonMode) => void) => { if (!lessonNeedsRoom()) openMenuAt(el, kindChoices(null, (k) => k !== 'self' && then(k))); };

  const blankLesson = (el: HTMLElement) => chooseType(el, (mode) => void run('Making your lesson…', failed('lesson'), (me) => newSharedDoc(me, 'lesson', '', '', { mode })));
  const blankDoc = () => void run('Making your document…', failed('document'), (me) => newSharedDoc(me, 'doc'));
  // It opens with words to play with, which say that they are samples.
  const blankMini = (game: MiniKind) => void run('Making your minigame…', failed('minigame'), async (me) => {
    const { sampleSet } = await import('./wordSets'), t = sampleSet(game);
    return newSharedDoc(me, 'minigame', t.name, '', { mini: withSamples(game, t.name, t.items, t.settings) });
  });
  const blankTool = (kind: ToolKind) => void run(`Making your ${TOOL[kind].thing}…`, failed(TOOL[kind].thing), (me) => newSharedDoc(me, kind));
  const blankCards = () => void run('Making your cards…', failed('set of cards'), (me) => newSharedDoc(me, 'flash'));
  const fromTemplate = (t: StartTemplate, el: HTMLElement) => {
    const go = (mode?: LessonMode) => void run(`Making your ${THING[t.app]}…`, failed(THING[t.app]), (me) => makeFromTemplate(t, me, mode));
    if (asksFirst(t)) chooseType(el, go);
    else go();
  };
  const uploadPdf = async (f: File) => {
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) {
      if (await ask(`“${f.name}” isn’t a PDF. You can add other files in My Files.`, { ok: 'Go to My Files' })) open('/my-files');
      return;
    }
    if (f.size > MAX_PDF) return void tell(tooBig(f.name));
    await run(`Uploading ${f.name}…`, `We couldn’t upload ${f.name}. Check your connection and try again.`, async (me) => {
      const bytes = new Uint8Array(await f.arrayBuffer());
      await openPdf(bytes).catch((e) => { throw new Error(whyNot(f.name, e), { cause: 'say' }); });
      return (await import('../pdf/pageTools')).newPdf(me, f.name.replace(/\.pdf$/i, ''), bytes);
    });
  };
  const card = (t: StartTemplate, colour = false): MakeCard => ({ id: t.app + t.id, name: t.name, about: t.about, art: <TemplatePage t={t} />, menu: asksFirst(t), ...(colour ? { colour: APP_COLOUR[t.app] } : {}), onPick: (el) => fromTemplate(t, el) });
  return { busy, run, blankLesson, blankDoc, blankMini, blankTool, blankCards, fromTemplate, uploadPdf, card };
}
