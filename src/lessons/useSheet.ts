import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { flattenTask, withFreshRefs, type MediaInfo, type MediaMap, type WsItem } from '../lib/worksheet';
import { sheetParts } from '../lib/worksheetHtml';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { coverMarkup } from '../components/Covers';
import type { ExportTask } from '../lib/textformat';

// The printed pieces of a lesson for the worksheet view: the page band and footer, and each task and
// section as the print engine draws it, with its pictures and QR codes.

export type SheetTask = { anchor?: string | null; identity?: import('../lib/identity').ActivityIdentity | null; family?: string | null; variant?: string | null; print?: { gap?: string; lines?: number | null; instr?: string; instrDoc?: JSONContent | null; show?: string; icon?: string; breakBefore?: 'column' | 'page' | null } | null; ylIcon?: string | null; id: string; kind?: string; title: string; instructions?: string; instrDoc?: JSONContent | null; content: JSONContent | null; hidden?: boolean };
export type SheetLook = { classId: string; itemId?: string; accent: string; className?: string; level?: string; cover?: string | null; lessonStyle?: import('../lib/lessonStyle').LessonStyle; coverHtml?: string; collectionName?: string; qr?: boolean; density?: import('../lib/worksheet').Density };

export function useSheet(title: string, tasks: SheetTask[], look: SheetLook, on: boolean) {
  // What prints: sections, and the tasks learners can see, in order.
  const shown = useMemo(() => withFreshRefs(tasks as never as ExportTask[]).filter((t) => t.kind === 'section' || (!t.hidden && t.content && t.print?.show !== 'screen')) as unknown as SheetTask[], [tasks]);
  const items = useMemo<WsItem[]>(
    () => shown.map((t) => (t.kind === 'section' ? { kind: 'section' as const, title: t.title } : { kind: 'task' as const, task: flattenTask({ ...t, content: t.content! } as ExportTask, look.lessonStyle) })),
    [shown, look.lessonStyle],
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
    if (!on) return;
    let off = false;
    const t = window.setTimeout(() => {
      Promise.all([sheetPictures(look.classId, items), sheetSounds(look.classId, items, look.accent, look.itemId)]).then(
        ([m, s]) => !off && setMedia({ media: m, sounds: s }),
        () => {},
      );
    }, 500);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [on, items, look.classId, look.itemId, look.accent]);
  return useMemo(() => {
    if (!on) return null;
    const p = sheetParts(title, items, { lessonStyle: look.lessonStyle, header: true, key: false, qr: look.qr !== false, collectionName: look.collectionName, paper: 'A4', columns: 1, density: look.density ?? 'cozy', accent: look.accent, className: look.className ?? '', level: look.level ?? '', cover, origin: location.origin, media: media.media, sounds: media.sounds });
    const byId: Record<string, { html: string; n: number; online: string[] }> = {};
    let n = 0;
    shown.forEach((t, i) => {
      const it = items[i];
      byId[t.id] = { html: p.pieces[i], n: t.kind === 'section' ? 0 : ++n, online: it.kind === 'task' ? it.task.online ?? [] : [] };
    });
    return { parts: { css: p.css, band: p.band, foot: p.foot, layout: p.layout, worksheets: p.worksheets }, byId };
  }, [on, title, items, shown, look.accent, look.className, look.level, look.lessonStyle, look.qr, look.collectionName, look.density, cover, media]);
}
