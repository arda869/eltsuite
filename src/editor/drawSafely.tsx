import { Component, type ReactNode } from 'react';
import { Node, type Editor, type Extensions } from '@tiptap/core';
import { isChunkError, reloadOnce } from '../components/AppError';
import { tellFault } from '../lib/faults';

// A file opens whatever is in it. An item that can't be drawn says so in its own place; everything else
// shows, and the item itself is untouched in the file.
const SAY = 'We couldn’t show this item. It’s still in your file.';

type P = { what: unknown; inline?: boolean; /** Nothing is shown in its place. */ quiet?: boolean; children: ReactNode };
export class Guard extends Component<P, { failed: boolean; what: unknown }> {
  state = { failed: false, what: this.props.what };
  static getDerivedStateFromError = () => ({ failed: true });
  // The item has changed (or a change was undone): it is drawn again.
  static getDerivedStateFromProps = (p: P, s: { what: unknown }) => (p.what === s.what ? null : { failed: false, what: p.what });
  componentDidCatch(e: unknown) { console.warn('An item couldn’t be drawn', e); if (isChunkError(e) && reloadOnce()) return; tellFault('part', e); }
  render() {
    if (this.state.failed && this.props.quiet) return null;
    const Tag = this.props.inline ? 'span' : 'div';
    return this.state.failed ? <Tag data-node-view-wrapper="" className="item-undrawn" contentEditable={false}>{SAY}</Tag> : this.props.children;
  }
}

/** The same nodes, where one whose view can't be made leaves the rest of the file standing. */
export const safeNodes = (list: Extensions): Extensions => list.map((ext) => {
  if (!(ext instanceof Node) || !ext.config.addNodeView) return ext;
  return ext.extend({
    addNodeView() {
      const make = this.parent?.();
      if (!make) return null as never;
      return (props) => {
        try { return make(props); } catch (e) {
          console.warn('An item couldn’t be drawn', e);
          tellFault('part', e);
          const dom = document.createElement(props.node.isInline ? 'span' : 'div');
          dom.className = 'item-undrawn'; dom.contentEditable = 'false'; dom.textContent = SAY;
          return { dom, ignoreMutation: () => true };
        }
      };
    },
  });
});

type Drawn = { reactElement: ReactNode; element: HTMLElement };
type Holder = { setRenderer: (id: string, r: Drawn) => void } | null;
/** Each item React draws in this editor stands alone: one that fails doesn't take the page with it. */
export function drawSafely(editor: Editor) {
  const e = editor as unknown as { contentComponent: Holder };
  let held = e.contentComponent;
  Object.defineProperty(editor, 'contentComponent', {
    configurable: true,
    get: () => held,
    set: (next: Holder) => {
      if (next) {
        const draw = next.setRenderer.bind(next);
        next.setRenderer = (id, r) => draw(id, { element: r.element, reactElement: <Guard what={r.reactElement} inline={r.element.tagName === 'SPAN'}>{r.reactElement}</Guard> });
      }
      held = next;
    },
  });
}
