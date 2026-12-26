import type { Node as TiptapNode, NodeViewRenderer, NodeViewRendererProps } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import './paper-face.css';

// In a Collab document, an element you are not working on looks as it will print: the timeline,
// calendar, word bank or matching task drawn in the worksheet house style, not its editing panels.
// Click it and it is chosen, keeping its paper look, with its settings beside the page; click it again and
// its editor opens in the same place. Click away and it goes back to paper. People who can only read the document always see the paper look.
//
// The paper look is the print engine's own drawing (flattenTask + inlineWorksheetHtml, with the
// worksheet house style), inside a shadow root so its styles never leak into the document.

let engine: Promise<{ html: (node: PmNode) => string; css: (accent: string) => string }> | null = null;
function loadEngine() {
  engine ??= Promise.all([import('../lib/worksheet'), import('../lib/worksheetHtml')]).then(([ws, wh]) => ({
    html: (node: PmNode) => wh.inlineWorksheetHtml(ws.flattenTask({ title: '', openBoxes: true, content: { type: 'doc', content: [node.toJSON()] } } as Parameters<typeof ws.flattenTask>[0])),
    css: (accent: string) => wh.sheetCss({ header: false, key: false, columns: 1, accent }),
  }));
  return engine;
}

const FACE_CSS = `
:host { all: initial; display: block; font-size: var(--pf-size, medium); }
.pf-sheet { --accent: var(--pf-accent, #d98f63); font: var(--pf-size, 10.2pt)/1.5 Fraunces, Georgia, serif; color: #262420; }
.pf-sheet .cols { columns: 1 !important; column-count: 1 !important; width: auto !important; height: auto !important; padding: 0 !important; margin: 0 !important; }
.pf-sheet .unit { margin: 0 !important; break-inside: auto; }
.pf-sheet .ex-body { margin-left: 0 !important; padding-left: 0 !important; }
.pf-sheet .doc-worksheet { margin: 0; }
.pf-sheet img, .pf-sheet svg { max-width: 100%; height: auto; }
`;

function paperFace(view: ReturnType<NodeViewRenderer>, props: NodeViewRendererProps): ReturnType<NodeViewRenderer> {
  // Before the page has been put in place, an element has no view yet; it is asked for again a moment later.
  if (!view.dom) return view;
  const host = document.createElement('div');
  host.className = 'pf-host';
  const paper = document.createElement('div');
  paper.className = 'pf-paper';
  paper.contentEditable = 'false';
  paper.setAttribute('role', 'button');
  paper.setAttribute('aria-label', `${props.node.type.name}. Click to choose it; click again to change it`);
  paper.tabIndex = -1;
  const shadow = paper.attachShadow({ mode: 'open' });
  const edit = document.createElement('div');
  edit.className = 'pf-edit';
  edit.append(view.dom);
  host.append(paper, edit);

  let node = props.node;
  let selected = false;
  let focused = false;
  let drawn = '';
  let timer = 0;
  const editable = () => props.editor.isEditable;
  // A question that keeps its printed look while chosen (src/editor/AtRest.tsx: its form is in its settings)
  // stays on paper here too, so choosing it changes nothing on the page.
  const rests = () => { const dom = view.dom as HTMLElement; return !!dom.classList?.contains('ar-rest') || !!dom.querySelector?.('.ar-rest'); };
  // A click chooses the element and it keeps its printed look. A click on it once it is chosen opens it to be
  // changed where it is; it goes back to paper when the cursor leaves it.
  let entered = false;
  // An element can also ask to be open where it is (Random pick's “Edit the cards”: data-in-place on its view).
  const asks = () => { const dom = view.dom as HTMLElement; return !!dom.matches?.('[data-in-place]') || !!dom.querySelector?.('[data-in-place]'); };
  const sync = () => host.classList.toggle('pf-active', editable() && (asks() || ((focused || (selected && entered)) && !rests())));
  const watch = new MutationObserver(() => sync());
  watch.observe(edit, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-in-place'] });
  const draw = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void loadEngine().then(({ html, css }) => {
        const key = JSON.stringify(node.toJSON());
        if (key === drawn) return;
        let body = '';
        try { body = html(node); } catch { host.classList.remove('pf-ready'); return; }
        if (!body.replace(/<[^>]+>/g, '').trim() && !/<(svg|img|table)\b/.test(body)) { host.classList.remove('pf-ready'); return; }
        const accent = getComputedStyle(host).getPropertyValue('--accent').trim() || '#d98f63';
        shadow.innerHTML = `<style>${css(accent)}${FACE_CSS}</style><div class="pf-sheet" style="--pf-accent:${accent}"><div class="cols"><div class="unit task"><div class="ex-body">${body}</div></div></div></div>`;
        drawn = key;
        host.classList.add('pf-ready');
      }).catch(() => host.classList.remove('pf-ready'));
    }, drawn ? 250 : 0);
  };
  // Click the paper: select the element, which opens its editor.
  paper.addEventListener('mousedown', (event) => {
    if (!editable()) return;
    event.preventDefault();
    if (selected && !rests()) { entered = true; sync(); return; }
    const pos = typeof props.getPos === 'function' ? props.getPos() : undefined;
    if (typeof pos === 'number') props.editor.chain().focus().setNodeSelection(pos).run();
  });
  host.addEventListener('focusin', () => { focused = true; sync(); });
  host.addEventListener('focusout', (event) => { if (!host.contains(event.relatedTarget as globalThis.Node | null)) { focused = false; sync(); } });
  draw();
  sync();

  return {
    dom: host,
    contentDOM: view.contentDOM,
    update(next, decorations, inner) {
      if (next.type !== node.type) return false;
      const ok = view.update ? view.update(next, decorations, inner) : true;
      if (ok) { node = next; draw(); sync(); }
      return ok;
    },
    selectNode() { selected = true; sync(); view.selectNode?.(); },
    deselectNode() { selected = false; entered = false; sync(); view.deselectNode?.(); },
    stopEvent(event: Event) { return paper.contains(event.target as globalThis.Node) ? false : view.stopEvent?.(event) ?? false; },
    ignoreMutation(mutation) {
      if (paper.contains(mutation.target as globalThis.Node) || mutation.target === host) return true;
      return view.ignoreMutation ? view.ignoreMutation(mutation) : true;
    },
    destroy() { window.clearTimeout(timer); watch.disconnect(); view.destroy?.(); },
  };
}

/** The same element, shown in its paper look whenever you are not editing it. */
export function withPaperFace(ext: TiptapNode): TiptapNode {
  if (!ext.config.addNodeView) return ext;
  return ext.extend({
    addNodeView() {
      const inner = this.parent!();
      return props => paperFace(inner(props), props);
    },
  });
}
