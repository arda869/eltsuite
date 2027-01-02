import type { JSONContent } from '@tiptap/react';
import type { Node as PMNode, Schema } from '@tiptap/pm/model';
import { newChoice, newGap } from './nodes';
import { newCalendar } from './CalendarNode';
import { newClock } from './ClockNode';
import { newFlashDeck } from './FlashDeckNode';
import { newPicturePanels } from './PicturePanels';
import { newTextBox, READ_STYLES, readingBox } from './TextBox';
import { BLOCKS } from './coursebook';
import { INLINE } from '../flash/deck';
import { addName, kindOfKey } from './addCatalogue';

// One element, started different ways. A gap can start as a typed gap, letter lines or word formation;
// a text box as a reading text, an information box or one of the lesson boxes. Each is one entry in the
// menus; a new one shows “Start as” in its bar (ElementBar) until you change it, and the words of
// every way still find it in search (addCatalogue: the kinds with `startAs`). The commands of the
// same keys (TaskEditor) make them with these builders, so a preset is made one way.

export type StartPreset = { key: string; make: () => JSONContent };

const calendarQuestion = () => ({ ...newCalendar(), attrs: { ...newCalendar().attrs, mode: 'slots' } });
const calendarPair = () => ({
  ...newCalendar(),
  attrs: { ...newCalendar().attrs, title: 'Find a time together', mode: 'slots', from: 14, to: 18, pair: { free: { A: ['0@14:00', '0@17:00', '1@15:00', '2@16:00', '3@14:00', '3@17:00', '4@15:00'], B: ['0@15:00', '1@14:00', '1@17:00', '2@14:00', '2@16:00', '3@15:00', '4@16:00'] } } },
});

// The lesson boxes that are one text box (not the model dialogue, which is several bubbles).
const BOX_BLOCKS = BLOCKS.filter((b) => { const made = b.make(); return made.length === 1 && made[0].type === 'textBox'; });

const PRESETS: Record<string, StartPreset[]> = {
  gap: [
    { key: 'gap', make: newGap },
    { key: 'lettergap', make: () => ({ ...newGap(), attrs: { ...newGap().attrs, letters: true } }) },
    { key: 'wordform', make: () => ({ ...newGap(), attrs: { ...newGap().attrs, stem: null } }) },
  ],
  choice: [
    { key: 'radio', make: () => newChoice('radio') },
    { key: 'truefalse', make: () => newChoice('radio', ['True', 'False']) },
    { key: 'notgiven', make: () => newChoice('radio', ['True', 'False', 'Not given']) },
  ],
  calendar: [
    { key: 'calendar', make: newCalendar },
    { key: 'calendar-q', make: calendarQuestion },
    { key: 'calendar-pair', make: calendarPair },
  ],
  clock: [
    { key: 'clock-show', make: () => newClock('show') },
    { key: 'clock', make: () => newClock('set') },
  ],
  flashDeck: INLINE.filter((k) => !k.use.race).map((k) => ({ key: k.key, make: () => newFlashDeck(k.key) })),
  picturePanels: [
    { key: 'panels', make: () => newPicturePanels('panels') },
    { key: 'panels-bubbles', make: () => newPicturePanels('bubbles') },
  ],
  textBox: [
    { key: 'textbox', make: () => newTextBox('paper') },
    ...READ_STYLES.map((s) => ({ key: 'read-' + s, make: () => readingBox(s) })),
    { key: 'info', make: () => newTextBox('info', 'sand', 'Grammar', '!') },
    ...BOX_BLOCKS.map((b) => ({ key: 'b-' + b.key, make: () => b.make()[0] })),
  ],
};

/** The ways an element of this type can start, or none. */
export const startPresets = (type: string): StartPreset[] => PRESETS[type] ?? [];
/** The builder for a key, when the key is a way to start an element. */
export const presetMaker = (key: string) => Object.values(PRESETS).flat().find((p) => p.key === key)?.make;

/** The name of a way to start, as the menus and Add window say it (“Word formation”). */
const OWN_NAME: Record<string, string> = { info: 'Information box' };
export function presetName(key: string): string {
  if (OWN_NAME[key]) return OWN_NAME[key];
  const kind = kindOfKey(key);
  if (kind) return kind.name;
  return addName(key, key);
}

// Ids and other made-up keys differ each time: leave them out when comparing.
const RANDOM = new Set(['id', 'docKey', 'activityItemId']);
const plain = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !RANDOM.has(k)).map(([k, x]) => [k, plain(x)]));
  return v;
};
const shapes = new WeakMap<Schema, Map<string, string>>();
function shapeOf(schema: Schema, p: StartPreset): string {
  let m = shapes.get(schema);
  if (!m) shapes.set(schema, (m = new Map()));
  let s = m.get(p.key);
  if (s === undefined) {
    try { s = JSON.stringify(plain(schema.nodeFromJSON(p.make()).toJSON())); } catch { s = ''; }
    m.set(p.key, s);
  }
  return s;
}

/** The ways that can start this element here (each one valid in this editor). */
export const presetsHere = (node: PMNode) => startPresets(node.type.name).filter((p) => shapeOf(node.type.schema, p) !== '');

/** The ready-made question a list of options still is (“True, false or not given”), whatever else was added to it since: its
 *  answer, a hint, a number. */
export function readyChoice(node: PMNode): string | null {
  const { options, display, multi } = node.attrs;
  if (node.type.name !== 'choice' || display !== 'radio' || multi) return null;
  return PRESETS.choice.find((p) => { const o = (p.make().attrs?.options ?? []) as string[]; return o.some(Boolean) && JSON.stringify(o) === JSON.stringify(options); })?.key ?? null;
}

/** The way this element was started, while it is still just as it was made; null once it has changed. */
export function untouchedPreset(node: PMNode): string | null {
  const list = presetsHere(node);
  if (list.length < 2) return null;
  const json = node.toJSON() as JSONContent, a = json.attrs;
  // The look a lesson gives a new box (boxForLesson) is not a change by the teacher.
  if (json.type === 'textBox' && a) json.attrs = { ...a, ...(a.style === 'exam' ? { style: 'box' } : {}), ...(a.style === 'info' ? { more: null } : {}) };
  const now = JSON.stringify(plain(json));
  return list.find((p) => shapeOf(node.type.schema, p) === now)?.key ?? null;
}
