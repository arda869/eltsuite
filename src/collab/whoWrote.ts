import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { relativePositionToAbsolutePosition, ySyncPluginKey } from 'y-prosemirror';
import * as Y from 'yjs';
import { tabFragments } from './tabs';

// Who wrote what: how many words of each person are still in the document, and, for one of them, which.

type Run = { by: string; at: number; text: string };
/** The words of a line, in the pieces each person wrote. */
function runs(t: Y.XmlText, pud: Y.PermanentUserData): Run[] {
  const out: Run[] = [];
  let at = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (let item = (t as any)._start; item; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const text = item.content?.str as string | undefined, last = out[out.length - 1];
    if (text) {
      const by = pud.getUserByClientId(item.id.client) ?? '';
      if (last?.by === by && last.at + last.text.length === at) last.text += text; else out.push({ by, at, text });
    }
    at += item.length;
  }
  return out;
}
const linesOf = (t: Y.XmlFragment | Y.XmlElement): Y.XmlText[] => t.toArray().flatMap((c) => (c instanceof Y.XmlText ? [c] : linesOf(c as Y.XmlElement)));

/** About how many words of each person are still in the document, every tab of it. */
export function contributions(doc: Y.Doc, pud: Y.PermanentUserData): Map<string, number> {
  const out = new Map<string, number>();
  for (const { fragment } of tabFragments(doc)) for (const line of linesOf(fragment)) for (const r of runs(line, pud)) {
    const n = r.text.split(/\s+/).filter(Boolean).length;
    if (n) out.set(r.by, (out.get(r.by) ?? 0) + n);
  }
  return out;
}

const KEY = new PluginKey<DecorationSet>('whoWrote');
/** Marks the words of one person in the text, on this screen only. null: nobody’s. Gives where the first of them are. */
export function markWords(editor: Editor, pud: Y.PermanentUserData, by: string | null, color = '#999'): number | null {
  const { state } = editor, s = ySyncPluginKey.getState(state) as { doc: Y.Doc; type: Y.XmlFragment; binding?: { mapping: Parameters<typeof relativePositionToAbsolutePosition>[3] } } | undefined, marks: Decoration[] = [];
  if (by !== null && s?.binding) for (const line of linesOf(s.type)) {
    const theirs = runs(line, pud).filter((r) => r.by === by && r.text.trim());
    const start = theirs.length ? relativePositionToAbsolutePosition(s.doc, s.type, Y.createRelativePositionFromTypeIndex(line, 0), s.binding.mapping) : null;
    if (start === null) continue;
    for (const r of theirs) {
      const from = start + r.at, to = from + r.text.length;
      if (to <= state.doc.content.size) marks.push(Decoration.inline(from, to, { class: 'cd-wrote', style: `--who: ${color}` }));
    }
  }
  const first = marks[0]?.from ?? null; // the set takes the list apart
  if (marks.length || KEY.getState(state)?.find().length) editor.view.dispatch(state.tr.setMeta(KEY, DecorationSet.create(state.doc, marks)).setMeta('addToHistory', false));
  return first;
}

export const WhoWrote = Extension.create({
  name: 'whoWrote',
  addProseMirrorPlugins: () => [new Plugin<DecorationSet>({
    key: KEY,
    state: { init: () => DecorationSet.empty, apply: (tr, was) => (tr.getMeta(KEY) as DecorationSet | undefined) ?? was.map(tr.mapping, tr.doc) },
    props: { decorations: (state) => KEY.getState(state) },
  })],
});
