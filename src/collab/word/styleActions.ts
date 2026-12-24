import type { Editor } from '@tiptap/core';
import type * as Y from 'yjs';
import { ask, askText, tell } from '../../lib/ask';
import type { Layout, TextStyle } from '../documentLayout';
import { freeName, isOwn, newStyleId, styleLabel, stylesOf, type StyleKey } from '../styles';
import { clearDirect, lookNow, setLayoutStep, setTextStyle, styleAt, undoOf, updateToMatch } from './paragraphStyle';

// What the Style part of the pane and Format → Paragraph styles do: the same actions in both.
export type StyleActions = ReturnType<typeof styleActions>;
export function styleActions(editor: Editor, doc: Y.Doc, layout: Layout) {
  const styles = layout.styles, set = (next: NonNullable<Layout['styles']>, what = Math.random() + '') => setLayoutStep(editor, doc, { styles: next }, false, what);
  const named = (v: string, except?: string) => (!v.trim() ? 'Type a name.' : stylesOf(styles).some((s) => s.k !== except && s.label.toLowerCase() === v.trim().toLowerCase()) ? 'This document has a style with that name. Choose another.' : '');
  return {
    now: () => styleAt(editor, styles),
    label: (k: StyleKey) => styleLabel(k, styles),
    use: (k: StyleKey) => setTextStyle(editor, k, styles),
    update: () => {
      const k = styleAt(editor, styles);
      updateToMatch(editor, doc, layout, k);
      void tell(`${styleLabel(k, styles)} now looks like this paragraph across the document.`);
    },
    make: async () => {
      const name = await askText('Name the new style. It starts with how this paragraph looks.', freeName('My style', styles), { ok: 'Make style', title: 'Make a new style', check: (v) => named(v) });
      if (!name || editor.isDestroyed) return null;
      const n = editor.state.selection.$from.parent, k = newStyleId();
      updateToMatch(editor, doc, layout, k, { base: n.type.name === 'heading' ? `h${n.attrs.level}` : 'p', ...inherited(editor, layout) }, freeName(name, styles));
      return k;
    },
    rename: async (k: StyleKey) => {
      const name = await askText('What should this style be called?', styleLabel(k, styles), { ok: 'Rename', title: 'Rename the style', check: (v) => named(v, k) });
      if (name) set({ ...styles, [k]: { ...styles?.[k], name: freeName(name, styles, k) } });
    },
    remove: async (k: StyleKey) => {
      const label = styleLabel(k, styles), base = styles?.[k]?.base, as = base && base !== 'p' ? styleLabel(base, styles) : 'Normal text';
      if (!(await ask(`Delete the style “${label}”? Text that uses it stays, and becomes ${as}. Undo brings the style back.`, { ok: 'Delete style', danger: true }))) return false;
      const next = { ...styles };
      delete next[k];
      set(next);
      return true;
    },
    change: (k: StyleKey, patch: Partial<TextStyle>) => {
      const next = { ...(styles?.[k] ?? {}), ...patch } as Record<string, unknown>;
      for (const key of Object.keys(next)) if (next[key] === undefined || next[key] === null || next[key] === '') delete next[key];
      // Typing one amount is one step; two settings are two.
      set({ ...styles, [k]: next as TextStyle }, k + Object.keys(patch).join());
    },
    /** Ours go back to how they started; the teacher's own stay. */
    reset: (k?: StyleKey) => set(Object.fromEntries(Object.entries(styles ?? {}).filter(([key]) => (k ? key !== k : isOwn(key))))),
  };
}
// A new style made from a paragraph that has one starts with everything that one gives it.
const inherited = (editor: Editor, layout: Layout): TextStyle => { const look = lookNow(editor, layout); delete look.name; delete look.base; return look; };
export { clearDirect, undoOf };
