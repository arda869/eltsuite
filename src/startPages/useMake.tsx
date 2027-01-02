import { useCallback, useEffect } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { ActivityKind } from '../communicative/model';
import { openMenuAt } from '../components/ContextMenu';
import { kindChoices } from '../components/LessonModeSwitch';
import { ask, tell } from '../lib/ask';
import { readNamesAhead } from '../lib/fileNames';
import { fetchFilePage } from '../lib/fetchAhead';
import { makingFile, useMakeFile } from '../lib/useMaking';
import { useAuth } from '../lib/auth';
import type { LessonMode } from '../lib/lessonMode';
import { useOpenFile } from '../lib/openFile';
import type { MiniKind } from '../minigames/model';
import { withSamples } from '../minigames/samples';
import type { ToolKind } from '../tools/model';
import { newSharedDoc, removeSharedDoc, type DocKind } from '../lib/sharedDocs';
import { MAX_PDF, openPdf } from '../pdf/pdfData';
import type { MakeCard } from './MakeRow';
import { TemplatePage } from './Preview';
import { APP_COLOUR } from './catalogue';
import type { LessonGame } from './gamesInLessons';
import { KIND, makeFromTemplate } from './make';
import type { MakingApp, StartTemplate } from './types';

const THING: Record<MakingApp, string> = { lessons: 'lesson', collab: 'document', pdf: 'PDF', minigames: 'minigame', surveys: 'survey', flashcards: 'set of cards', talks: 'conversation', writing: 'writing task', pronunciation: 'practice' };
export const tooBig = (name: string) => `“${name}” is larger than 30 MB, which is the limit for a PDF. Make it smaller first, for example by saving it with smaller pictures.`;
export const whyNot = (name: string, e: unknown) => (e instanceof Error && e.name === 'PasswordException' ? `“${name}” has a password. Save a copy without the password, then upload it.` : `We couldn’t open “${name}” as a PDF. Check that it opens on your device, then try again.`);
/** The button in More templates. */
export const makeLabel = (t: StartTemplate) => `Make this ${THING[t.app]}`;
/** A lesson asks its type first, as New lesson does. */
export const asksFirst = (t: StartTemplate) => t.app === 'lessons';

// Making a file from a start page: blank, from a template, or a PDF from the teacher's device. One at a time. What is
// made has the waiting screen (src/lib/useMaking.ts).
export function useMake() {
  const { user } = useAuth();
  const open = useOpenFile(), makeFile = useMakeFile();
  // The names in My Files and the file page's code are fetched as the pointer or the keyboard comes near a way to make something.
  const near = useCallback((kind?: DocKind) => { if (user) { readNamesAhead({ owner: user.uid }); fetchFilePage(kind); } }, [user]);
  useEffect(() => { const t = window.setTimeout(near, 400); return () => window.clearTimeout(t); }, [near]);
  /** A PDF made from what is on the device: `doing` says what is happening. */
  const run = async (doing: string, failed: string, make: (owner: { uid: string; name: string }) => Promise<string>) =>
    !!user && makeFile({ ...makingFile('pdf'), line: doing, failed }, () => make({ uid: user.uid, name: user.displayName || 'Teacher' }));
  const blank = (kind: DocKind, rest?: Parameters<typeof newSharedDoc>[4]) => {
    if (user) void makeFile(makingFile(kind, rest?.mode), () => newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, kind, '', '', { ...rest, toOpen: true }));
  };
  const chooseType = (el: HTMLElement, then: (m: LessonMode) => void) => openMenuAt(el, kindChoices(null, (k) => k !== 'self' && then(k)));

  const blankLesson = (el: HTMLElement) => chooseType(el, (mode) => blank('lesson', { mode }));
  const blankDoc = () => blank('doc');
  // It opens with words to play with, which say that they are samples.
  const blankMini = (game: MiniKind) => {
    if (user) void makeFile(makingFile('minigame'), async () => {
      const { sampleSet } = await import('./wordSets'), t = sampleSet(game);
      return newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'minigame', t.name, '', { mini: withSamples(game, t.name, t.items, t.settings), toOpen: true });
    });
  };
  /** A lesson with one of the games that are played in lessons as its first task. It asks the lesson's type first. */
  const lessonWithGame = (g: LessonGame, el: HTMLElement) => chooseType(el, (mode) => {
    if (user) void makeFile(makingFile('lesson', mode), async () => {
      const [{ newCommunicativeActivity }, { appendTasksFromImport }, { FILE_LESSON }] = await Promise.all([import('../communicative/newActivity'), import('../lib/transfer'), import('../lib/tasks')]);
      const id = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'lesson', g.name, '', { standaloneLesson: true, mode });
      try {
        await appendTasksFromImport(FILE_LESSON + id, '', [{ kind: 'task', title: g.name, content: { type: 'doc', content: [newCommunicativeActivity(g.kind as ActivityKind) as JSONContent] }, line: 1 }], 0);
        return id;
      } catch (e) { await removeSharedDoc(id).catch(() => {}); throw e; }
    });
  });
  const blankTool = (kind: ToolKind) => blank(kind);
  const blankCards = () => blank('flash');
  const fromTemplate = (t: StartTemplate, el: HTMLElement) => {
    const go = (mode?: LessonMode) => { if (user) void makeFile(makingFile(KIND[t.app], mode), () => makeFromTemplate(t, { uid: user.uid, name: user.displayName || 'Teacher' }, mode)); };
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
  return { near, run, blank, blankLesson, lessonWithGame, blankDoc, blankMini, blankTool, blankCards, fromTemplate, uploadPdf, card };
}
