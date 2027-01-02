import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { MediaInfo, MediaMap, WsItem } from '../lib/worksheet';
import { versionLetter } from '../lib/identity';
import { coverMarkup } from '../components/Covers';
import type { ExportTask } from '../lib/textformat';

// The printed pieces of a lesson for the worksheet view: the page band and footer, and each task and
// section as the print engine draws it, with its pictures and QR codes.

export type SheetTask = { anchor?: string | null; identity?: import('../lib/identity').ActivityIdentity | null; family?: string | null; variant?: string | null; print?: { place?: string | null; gap?: string; lines?: number | null; instr?: string; instrDoc?: JSONContent | null; show?: string; icon?: string; breakBefore?: 'column' | 'page' | null } | null; ylIcon?: string | null; id: string; kind?: string; title: string; instructions?: string; instrDoc?: JSONContent | null; content: JSONContent | null; hidden?: boolean };
export type SheetLook = { classId: string; itemId?: string; accent: string; className?: string; level?: string; cover?: string | null; lessonStyle?: import('../lib/lessonStyle').LessonStyle; coverHtml?: string; collectionName?: string; qr?: boolean; density?: import('../lib/worksheet').Density; /** Whose sheet it is, in the heading: A, B… */ letter?: string; /** A test's time limit. */ minutes?: number | null };

type Engine = typeof import('./sheetEngine');
let engine: Engine | null = null;
/** Ahead of need, so the Paper view opens at once. */
export const fetchSheetEngine = () => import('./sheetEngine').then((m) => { engine = m; });

// all: every task with its versions, when they print together: a task in versions is then worksheets 2A and 2B.
export function useSheet(title: string, tasks: SheetTask[], look: SheetLook, on: boolean, onFail: (why: unknown) => void, all?: SheetTask[]) {
  const [ready, setReady] = useState(!!engine), e = ready ? engine : null;
  useEffect(() => {
    if (!on || ready) return;
    let off = false;
    fetchSheetEngine().then(() => !off && setReady(true), (why) => !off && onFail(why));
    return () => { off = true; };
  }, [on, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // What prints: sections, and the tasks learners can see, in order.
  const shown = useMemo(() => {
    if (!e) return [];
    const versions = (t: SheetTask) => (!all || !t.family || t.family !== t.id ? [] : all.filter((v) => v.family === t.id && v.id !== t.id && versionLetter(v.variant)).sort((a, b) => versionLetter(a.variant).localeCompare(versionLetter(b.variant))));
    return e.withFreshRefs(tasks.flatMap((t) => [t, ...versions(t)]) as never as ExportTask[]).filter((t) => t.kind === 'section' || (!t.hidden && t.content && t.print?.show !== 'screen')) as unknown as SheetTask[];
  }, [tasks, all, e]);
  const items = useMemo<WsItem[]>(
    () => !e ? [] : shown.map((t) => (t.kind === 'section' ? { kind: 'section' as const, title: t.title } : { kind: 'task' as const, task: e.flattenTask({ ...t, content: t.content! } as ExportTask, look.lessonStyle) })),
    [shown, look.lessonStyle, e],
  );
  // Pictures and QR codes take a moment: read again a little after the tasks change.
  const [media, setMedia] = useState<{ media: MediaMap; sounds: Record<string, MediaInfo> }>({ media: {}, sounds: {} });
  const [cover, setCover] = useState('');
  useEffect(() => {
    if (!on) return;
    if (look.coverHtml !== undefined) { setCover(look.coverHtml); return; }
    coverMarkup(look.cover, look.classId).then(setCover, () => setCover(''));
  }, [on, look.cover, look.classId, look.coverHtml]);
  useEffect(() => {
    if (!on || !e) return;
    let off = false;
    const t = window.setTimeout(() => {
      Promise.all([e.sheetPictures(look.classId, items), e.sheetSounds(look.classId, items)]).then(
        ([m, s]) => !off && setMedia({ media: m, sounds: s }),
        () => {},
      );
    }, 500);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [on, items, look.classId, e]);
  return useMemo(() => {
    if (!on || !e) return null;
    const p = e.sheetParts(title, items, { lessonStyle: look.lessonStyle, letter: look.letter, minutes: look.minutes, header: true, key: false, qr: look.qr !== false, collectionName: look.collectionName, paper: 'A4', columns: 1, density: look.density ?? 'cozy', accent: look.accent, className: look.className ?? '', level: look.level ?? '', cover, origin: location.origin, media: media.media, sounds: media.sounds, code: e.hasLessonCode(look.classId) ? e.CODE_DRAWING : null });
    const byId: Record<string, { html: string; n: number; online: string[] }> = {};
    let n = 0;
    shown.forEach((t, i) => {
      const it = items[i];
      byId[t.id] = { html: p.pieces[i], n: t.kind === 'section' || !p.pieces[i] ? 0 : ++n, online: it.kind === 'task' ? it.task.online ?? [] : [] };
    });
    return { parts: { css: p.css, band: p.band, foot: p.foot, layout: p.layout, worksheets: p.worksheets, code: p.code, credits: p.credits }, byId };
  }, [on, title, items, shown, look.accent, look.className, look.level, look.lessonStyle, look.qr, look.collectionName, look.density, look.classId, look.letter, look.minutes, cover, media, e]);
}
