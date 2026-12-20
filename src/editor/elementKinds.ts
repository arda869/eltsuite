import { useEffect, useRef } from 'react';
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
  /** The class (or other space) the editor's files belong to. */
  space: string;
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
  /** Whether this one has anything to set (when only some of its kind do). */
  hasPanel?: (node: PMNode) => boolean;
  /** The bar also shows while the cursor is anywhere inside the element (boxes, tables, lists). */
  within?: boolean;
  /** Its own bar choices already cover the ways it can start (StartAs), so the bar shows no “Start as”.
   * `true`: one of its choices covers every way. `{ choice, same }`: the ways go into the select called
   * `choice`; `same` names the option each way already is, and the rest join that list while the element
   * is untouched. Picking one of them while untouched starts it that way. */
  ownStart?: true | { choice: string; same: Record<string, string> };
  /** Settings opens by itself when the element is new and still empty. */
  empty?: (node: PMNode) => boolean;
};

const KINDS = new Map<string, ElementKind>();
/** Editors that show the element bar. Old in-view grips step aside there, so each element has one grip. */
export const BAR_EDITORS = new WeakSet<Editor>();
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

// Some bar choices change what the element's own view shows (“As a learner”, a crop window). The bar
// asks the view by this event; the view answers with useElementAct and tells the bar what it shows
// with data-el-* attributes on its wrapper, so a pressed button stays in step.
const ELEMENT_ACT = 'll:element-act';
export const ELEMENT_STATE = 'll:element-state';
export function elementAct(pos: number, act: string) {
  window.dispatchEvent(new CustomEvent(ELEMENT_ACT, { detail: { pos, act } }));
}
export function useElementAct(getPos: (() => number | undefined) | boolean | undefined, acts: Record<string, () => void>, shown: unknown[] = []) {
  const ref = useRef(acts);
  ref.current = acts;
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ pos: number; act: string }>).detail;
      if (typeof getPos === 'function' && getPos() === d.pos) ref.current[d.act]?.();
    };
    window.addEventListener(ELEMENT_ACT, on);
    return () => window.removeEventListener(ELEMENT_ACT, on);
  }, [getPos]);
  useEffect(() => {
    window.dispatchEvent(new Event(ELEMENT_STATE));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, shown);
}
/** What the element's view shows now, from its data-el-<key> attribute. */
export function viewState(editor: Editor, pos: number, key: string) {
  const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
  if (!dom || !(dom instanceof HTMLElement)) return '';
  const w = dom.hasAttribute('data-el-' + key) ? dom : dom.querySelector<HTMLElement>('[data-el-' + key + ']');
  return w?.getAttribute('data-el-' + key) ?? '';
}
