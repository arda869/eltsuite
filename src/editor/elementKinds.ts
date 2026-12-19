import type { ComponentType } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';

// Every element inside a task is edited the same way (src/editor/ElementBar.tsx): click it to select
// it, and one bar shows above it with its grip, its name, one or two main choices, Example and No
// correct answer where they apply, Settings and the ⋯ menu. Each element says here what goes in its
// bar and its Settings panel. The element files register themselves, so this file imports none of them.

export type ElementProps = {
  editor: Editor;
  node: PMNode;
  pos: number;
  /** Change the element's attributes. The change is kept at once, like typing. */
  update: (attrs: Record<string, unknown>) => void;
};

export type BarChoice =
  | { type: 'seg'; label: string; value: string; options: { value: string; label: string; tip?: string }[]; set: (value: string) => void }
  | { type: 'select'; label: string; value: string; options: { value: string; label: string }[]; set: (value: string) => void }
  | { type: 'button'; label: string; tip?: string; pressed?: boolean; disabled?: boolean; run: () => void };

export type ElementKind = {
  /** The element's name, in sentence case, as teachers know it. */
  name: string | ((node: PMNode) => string);
  /** One or two main choices for the bar. */
  choices?: (p: ElementProps) => BarChoice[];
  /** Offers “Example” (the `example` attribute). */
  example?: boolean | ((node: PMNode) => boolean);
  /** Offers “No correct answer” (the `noCorrectAnswer` attribute). */
  noAnswer?: boolean | ((node: PMNode) => boolean);
  /** The Settings panel. Build it from ElementPanel so its sections keep one order. */
  Panel?: ComponentType<ElementProps>;
  /** The bar also shows while the cursor is anywhere inside the element (boxes, tables, lists). */
  within?: boolean;
  /** Settings opens by itself when the element is new and still empty. */
  empty?: (node: PMNode) => boolean;
};

const KINDS = new Map<string, ElementKind>();
export function registerElement(type: string, kind: ElementKind) {
  KINDS.set(type, kind);
}
export const elementKind = (type: string) => KINDS.get(type);
export const elementName = (node: PMNode) => {
  const k = KINDS.get(node.type.name);
  return !k ? '' : typeof k.name === 'function' ? k.name(node) : k.name;
};
export const kindFlag = (flag: ElementKind['example'], node: PMNode) => (typeof flag === 'function' ? flag(node) : !!flag);

export const OPEN_SETTINGS = 'll:element-settings';
/** Open an element's Settings, for example when it is new and still empty. */
export function openElementSettings(editor: Editor, pos: number) {
  window.setTimeout(() => editor.view.dom.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: pos })), 0);
}
