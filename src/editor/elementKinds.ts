import { createContext, useContext, useEffect, useRef } from 'react';
import type { ComponentType, ReactNode } from 'react';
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

/** `quick`: also on the small bar that stands by the chosen element (two at most, the ones used most).
 * Every choice is in the element's tab in the right-hand pane; the small bar is only a shortcut to these. */
export type BarChoice = (
  | { type: 'seg'; label: string; value: string; options: { value: string; label: string; tip?: string }[]; set: (value: string) => void }
  | { type: 'select'; label: string; value: string; options: { value: string; label: string }[]; set: (value: string) => void }
  | { type: 'button'; label: string; tip?: string; pressed?: boolean; disabled?: boolean; run: () => void }
) & { quick?: boolean; /** The element's own settings place it in the tab (`useElementChoice`), not the row at the top. */ inPanel?: boolean; /** A button that comes before everything else in the tab: what the element is drawn in. */ first?: boolean; /** The question window of Messages has this on the question itself. */ onPage?: boolean };
/** The small bar's buttons, two at most: the choices marked quick, or, for a kind that marks none, its first two
 * (a kind lists what is used most first). They are the tab's own choices, so the bar never offers what the tab lacks. */
export const quickChoices = (choices: BarChoice[]) => { const quick = choices.filter((c) => c.quick); return (quick.length ? quick : choices).slice(0, 2); };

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
  /** Its Settings panel puts each choice where it belongs among its sections (with useElementChoice),
   * so the tab draws no row of choices above it. Each choice must be placed: a test checks the small bar's are. */
  placesChoices?: boolean;
  /** Its Settings panel holds “Example” and “No correct answer” itself (PMarking), so the tab draws no row for them. */
  placesFlags?: boolean;
  /** Whether this one has anything to set (when only some of its kind do). */
  hasPanel?: (node: PMNode) => boolean;
  /** The bar also shows while the cursor is anywhere inside the element (boxes, tables, lists). */
  within?: boolean;
  /** Its own bar choices already cover the ways it can start (StartAs), so the bar shows no “Start as”.
   * `true`: one of its choices covers every way. `{ choice, same }`: the ways go into the select called
   * `choice`; `same` names the option each way already is, and the rest join that list while the element
   * is untouched. Picking one of them while untouched starts it that way. */
  ownStart?: true | { choice: string; same: Record<string, string> };
  /** Its own form is drawn in its settings (a question that rests as learners see it, src/editor/AtRest.tsx), so
   * it has settings to open even with no panel and no choices. */
  ownForm?: boolean;
  /** Settings opens by itself when the element is new and still empty. */
  empty?: (node: PMNode) => boolean;
};

/** In a Settings panel: the control for one of the element's choices, by its label (the same control the
 * small bar shows). Null when the element has no such choice just now. */
export const ElementChoices = createContext<(label: string) => ReactNode>(() => null);
export const useElementChoice = () => useContext(ElementChoices);

const KINDS = new Map<string, ElementKind>();
/** Every registered kind (for tests and lists). */
export const elementKinds = () => [...KINDS.entries()];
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

// A document can stand some elements free on the page, with the words round them (src/collab/objects). It
// registers how here, so a lesson, which has no such thing, never loads it.
export type PlaceKit = { takes: (p: ElementProps) => boolean; stands: (editor: Editor, pos: number) => boolean; drag: (editor: Editor, pos: number, e: { clientX: number; clientY: number; preventDefault?: () => void }, onClick: () => void) => void; Panel: ComponentType<ElementProps> };
let kit: PlaceKit | null = null;
export const setPlaceKit = (k: PlaceKit) => { kit = k; };
export const placeKit = () => kit;

/** An element's own controls, which stand outside it on the page. A press on one never leaves the element, or what is
 *  chosen in it (a square, a card): the small bar, its Settings (a sheet on a phone), its menus and their lists. */
export const ELEMENT_PARTS = '.el-win, .el-quick, .el-rail, .el-strip, .el-bar, .el-panel, .block-menu, .menu, .sel-list, .pick-over, .nsel-pop, .pho-over, [role="listbox"]';
export const OPEN_SETTINGS = 'll:element-settings';
/** Open an element's Settings, for example when it is new and still empty. */
export function openElementSettings(editor: Editor, pos: number) {
  window.setTimeout(() => editor.view.dom.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: pos })), 0);
}

// Some bar choices open something in the element's own view (its data, its brief). The bar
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
