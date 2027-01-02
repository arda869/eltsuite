import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { listWords, type PdfRef } from './client';
import { followWords } from './moveMarks';
import type { PdfEdit } from './types';

// The highlights over a paragraph whose words are being changed (moveMarks.ts works out their places).

type Mark = { page: number; x: number; y: number; w: number; h: number; color: string; g?: string };
type Moved = { was: PMNode[]; now: Mark[] };

/** The highlights on this page that have to move once `edit` is saved for the block. */
export async function marksAfter(editor: Editor | null, file: PdfRef, page: number, block: string, edits: PdfEdit[], edit: PdfEdit | null): Promise<Moved[]> {
  const groups = new Map<string, PMNode[]>();
  editor?.state.doc.firstChild?.forEach((n, o) => { if (n.type.name === 'pdfMark' && n.attrs.page === page) { const k = String(n.attrs.g || o); groups.set(k, [...(groups.get(k) ?? []), n]); } });
  if (!groups.size) return [];
  const wordsOf = async (l: PdfEdit[]) => (await listWords(file, page, l)).blocks.find((b) => b.id === block)?.words ?? [];
  const before = await wordsOf(edits), after = await wordsOf([...edits.filter((e) => e.id !== block), ...(edit ? [edit] : [])]);
  return [...groups.values()].flatMap((was) => {
    const rows = followWords(before, after, was.map((n) => n.attrs as Mark));
    // No words left to be on: they may be about to be written again, so it stays where it was.
    if (!rows?.length) return [];
    const { color, g } = was[0].attrs as Mark, id = g || (rows.length > 1 ? Math.random().toString(36).slice(2, 9) : '');
    return [{ was, now: rows.map((r) => ({ page, ...r, color, g: id })) }];
  });
}
export function putMarks(editor: Editor, moved: Moved[]) {
  if (!moved.length) return;
  const { tr, schema, doc } = editor.state, at = new Map<PMNode, number>();
  doc.firstChild?.forEach((n, o) => void at.set(n, o + 1));
  for (const { was, now } of moved) {
    if (was.some((n) => !at.has(n))) continue; // changed by somebody else since
    const first = tr.mapping.map(at.get(was[0])!);
    tr.insert(first, now.map((a) => schema.nodes.pdfMark.create(a)));
    for (const n of was) { const p = tr.mapping.map(at.get(n)!); tr.delete(p, p + n.nodeSize); }
  }
  if (tr.docChanged) editor.view.dispatch(tr);
}
