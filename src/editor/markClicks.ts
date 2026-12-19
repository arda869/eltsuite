import { useEffect } from 'react';
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

// Marked words open their own panel when clicked, like any element: a defined word its definition,
// linked words their link, labelled words their grammar label, pronunciation marks the
// Pronunciation tool. The caret still goes where you clicked, so the panel acts on those words.
export const OPEN_MARK = 'll:open-mark';
const MARKS = ['definition', 'link', 'lessonLink', 'glabel', 'sstress', 'inton', 'speechSound'];

export const MarkClicks = Extension.create({
  name: 'markClicks',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('markClicks'),
        props: {
          handleClick(view, pos, event) {
            if (!view.editable || event.button !== 0 || event.shiftKey || event.metaKey || event.ctrlKey) return false;
            const $p = view.state.doc.resolve(pos);
            const marks = [...($p.nodeAfter?.marks ?? []), ...($p.nodeBefore?.marks ?? [])];
            // Only marks on both sides of the click (inside the words, not at their edge), or on the word clicked.
            const hit = MARKS.find((m) => ($p.nodeAfter?.marks ?? []).some((x) => x.type.name === m) && ($p.nodeBefore?.marks ?? []).some((x) => x.type.name === m))
              ?? MARKS.find((m) => marks.some((x) => x.type.name === m) && (event.target as HTMLElement | null)?.closest?.('a, .def-word, .pr-gl, .pr-ss, .pr-it, .pr-sd, .lesson-link'));
            if (!hit) return false;
            window.setTimeout(() => view.dom.dispatchEvent(new CustomEvent(OPEN_MARK, { detail: hit })), 0);
            return false;
          },
        },
      }),
    ];
  },
});

// Opens the definition or link panel of an editor when its marked words are clicked.
export function useMarkPanels(editor: { view: { dom: HTMLElement } } | null, setDef: (v: boolean) => void, setLink: (v: boolean) => void) {
  useEffect(() => {
    if (!editor) return;
    let dom: HTMLElement;
    try {
      dom = editor.view.dom;
    } catch {
      return;
    }
    const open = (e: Event) => {
      const m = (e as CustomEvent<string>).detail;
      if (m === 'definition') setDef(true);
      if (m === 'link' || m === 'lessonLink') setLink(true);
    };
    dom.addEventListener(OPEN_MARK, open);
    return () => dom.removeEventListener(OPEN_MARK, open);
  }, [editor, setDef, setLink]);
}
