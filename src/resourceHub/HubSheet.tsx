import { useMemo } from 'react';
import type { JSONContent } from '@tiptap/react';
import { SheetView, type Zoom } from '../lessons/SheetView';
import { useSheet, type SheetTask } from '../lessons/useSheet';
import type { HubCollection } from './catalog';
import type { HubEditorSection } from './hubEditorData';
import type { LessonStyle } from '../lib/lessonStyle';
import './hubSheet.css';

// The Resource Hub's preview of a lesson: the whole worksheet, every activity one after another, drawn by
// the same print engine as the lesson editor's Paper view, under the collection's own header.

const paperContent = (node: JSONContent): JSONContent => ({ ...node,
  ...(node.type === 'subTask' ? { attrs: { ...node.attrs, instr: node.attrs?.instr?.trim() || node.attrs?.paperInstr || '' } } : {}),
  ...(node.content ? { content: node.content.map(paperContent) } : {}),
});

export function HubSheet({ title, level, lessonStyle, sections, collection, focus, zoom }: { title: string; level?: string; lessonStyle?: LessonStyle; sections: HubEditorSection[]; collection?: HubCollection; focus?: string; zoom: Zoom }) {
  const tasks = useMemo<SheetTask[]>(() => sections.filter(s => s.audience === 'learner').map(s => {
    // One instruction serves screen and paper; older sections may have words for paper only.
    const older = !s.instructions.trim() && !s.instrDoc;
    const instructions = older ? s.printInstructions?.trim() ?? '' : s.instructions;
    const instrDoc = (older ? s.printInstrDoc : s.instrDoc) ?? null;
    return { id: s.id, kind: 'task', title: s.versionLabel ? `${s.title} · ${s.versionLabel}` : s.title, instructions, instrDoc, content: paperContent(s.content) };
  }), [sections]);
  const sheet = useSheet(title, tasks, {
    classId: '', accent: collection?.paperAccent || collection?.accent || '#c96b4a', className: collection?.title ?? '', level,
    lessonStyle, collectionName: collection?.title ?? '', coverHtml: '',
  }, true);
  if (!sheet) return null;
  return (
    <div className="rh-sheet sh-left">
      <SheetView parts={sheet.parts} zoom={zoom} focus={focus} blocks={tasks.map(t => ({ id: t.id, title: t.title, html: sheet.byId[t.id]?.html ?? '' }))} />
    </div>
  );
}
