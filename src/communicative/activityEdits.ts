import type { Editor, JSONContent } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { newId } from '../lib/tasks';
import type { GridChange } from './ItemGrid';
import { mainWords, ownTitle } from './richFields';
import { FISH_SETS, fishSets, sameSet } from './goFish';
import { configFromNode, sameActivityPictureFrame, type ActivityItem, type ActivityKind, type ActivitySettings } from './model';
import { savedSettings } from './way';

// Changes to an activity's cards, each as one step so one undo takes it back. The lesson editor's activity
// (ActivityEditor.tsx) and its edit window (ActivityPanel.tsx) both write through these.

/** Where card `n` of the activity at `pos` starts, or null. */
export function cardPos(editor: Editor, pos: number, n: number): number | null {
  const parent = editor.state.doc.nodeAt(pos); if (!parent || n < 0 || n >= parent.childCount) return null;
  let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; return at;
}

/** New cards first (at the end, or before Finish on a board), then each changed cell. */
export function applyGridAt(editor: Editor, pos: number, kind: ActivityKind, changes: GridChange[], add: number) {
  const c = { kind };
  editor.commands.command(({ tr, state }) => {
    const { pickCard, paragraph } = state.schema.nodes;
    const here = () => tr.doc.nodeAt(pos);
    const childAt = (n: number) => { const parent = here(); if (!parent || n >= parent.childCount) return null; let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; return { at, node: parent.child(n) }; };
    if (add > 0) {
      const parent = here(); if (!parent) return false;
      const index = c.kind === 'board' ? Math.max(0, parent.childCount - 1) : parent.childCount;
      const at = index < parent.childCount ? childAt(index)!.at : pos + parent.nodeSize - 1;
      tr.insert(at, Array.from({ length: add }, () => pickCard.create({ activityItemId: newId(), title: '' }, paragraph.create())));
    }
    // A card's words go in place of the words it had; a picture or question it holds from before stays.
    const ownName = ownTitle(c.kind) || c.kind === 'caseConference';
    const para = (v: string): JSONContent => v ? { type: 'paragraph', content: [{ type: 'text', text: v }] } : { type: 'paragraph' };
    const hasWords = (n: PMNode) => !!mainWords({ title: '', content: n.toJSON().content }, true).text;
    for (const ch of [...changes].sort((a, b) => b.row - a.row)) {
      const card = childAt(ch.row); if (!card) continue;
      const attrs = { ...card.node.attrs }, v = ch.value;
      const rich = { ...(attrs.rich ?? {}) } as Record<string, JSONContent>;
      let words: JSONContent[] | null = null;
      if (ch.key === 'title') {
        if (ownName) { if (ch.doc) rich.title = ch.doc; else delete rich.title; }
        else if (ch.doc) words = ch.doc.content ?? [para(v)];
        else if (hasWords(card.node) || !attrs.title) words = [para('')];
        attrs.title = v;
      }
      else if (ch.key === 'special') { attrs.special = v || null; if (v === 'back' && !attrs.move) attrs.move = 2; }
      else if (ch.key === 'move') attrs.move = Math.max(1, Math.min(99, Number.parseInt(v, 10) || 2));
      else if (ch.key === 'accepted') attrs.accepted = v.split('|').map(x => x.trim()).filter(Boolean);
      else if (ch.key === 'options') attrs.options = v.split(/;|\n/).map(x => x.trim()).filter(Boolean);
      else if (ch.key === 'taboo') attrs.taboo = v.split(/,|;|\n/).map(x => x.trim()).filter(Boolean).slice(0, 5);
      else if (ch.key === 'useful') attrs.useful = v.split(/\s*·\s*|\n/).map(x => x.trim()).filter(Boolean).join('\n');
      else if (ch.key === 'text') words = ch.doc?.content ?? [para(v)];
      else attrs[ch.key] = v;
      if (!['title', 'text', 'special', 'move', 'accepted'].includes(ch.key)) { if (ch.doc) rich[ch.key] = ch.doc; else delete rich[ch.key]; }
      attrs.rich = Object.keys(rich).length ? rich : null;
      tr.setNodeMarkup(card.at, undefined, attrs);
      if (words) {
        const fresh = childAt(ch.row)!, kept = mainWords({ title: '', content: fresh.node.toJSON().content }, true);
        const next = [...words, ...(kept.inContent ? [kept.inContent] : []), ...kept.rest];
        try { tr.replaceWith(fresh.at + 1, fresh.at + fresh.node.nodeSize - 1, next.map(n => state.schema.nodeFromJSON(n))); }
        catch { tr.replaceWith(fresh.at + 1, fresh.at + fresh.node.nodeSize - 1, paragraph.create(null, v ? state.schema.text(v) : null)); }
      }
    }
    return true;
  });
}

/** A card's picture: its own, in place of one it held in its text from before. */
export function setPictureAt(editor: Editor, pos: number, n: number, key: 'picture' | 'matchPicture', picture: ActivityItem['picture']) {
  const at = cardPos(editor, pos, n); if (at === null) return;
  editor.commands.command(({ tr, state }) => {
    const card = tr.doc.nodeAt(at); if (!card) return false;
    tr.setNodeMarkup(at, undefined, { ...card.attrs, [key]: picture ?? null });
    const json = card.toJSON().content as JSONContent[] | undefined, old = key === 'picture' ? mainWords({ title: '', content: json }, true).inContent : undefined;
    if (old && json) {
      const next = json.filter(x => x !== old);
      tr.replaceWith(at + 1, at + card.nodeSize - 1, (next.length ? next : [{ type: 'paragraph' }]).map(x => state.schema.nodeFromJSON(x)));
    }
    return true;
  });
}

/** One of the two pictures of Spot the difference. The differences belong to the picture as it lies in its frame:
 * another picture, or another fit, clears them. Its description doesn't. */
export function setSpotPicture(editor: Editor, pos: number, n: number, picture: ActivityItem['picture']) {
  const at = cardPos(editor, pos, n), was = editor.state.doc.nodeAt(pos)?.child(n).attrs.picture as ActivityItem['picture']; if (at === null) return;
  editor.commands.command(({ tr }) => {
    tr.setNodeMarkup(at, undefined, { ...tr.doc.nodeAt(at)!.attrs, picture: picture ?? null });
    const now = tr.doc.nodeAt(pos);
    if (now && !sameActivityPictureFrame(picture, was)) tr.setNodeMarkup(pos, undefined, { ...now.attrs, settings: savedSettings({ ...configFromNode(now.toJSON()).settings, differences: [] }, now.attrs.settings) });
    return true;
  });
}

/** Takes cards away, keeping at least `keep`. Returns how many went. */
export function removeCardsAt(editor: Editor, pos: number, rows: number[], keep = 1): number {
  const parent = editor.state.doc.nodeAt(pos); if (!parent) return 0;
  const drop = [...new Set(rows)].filter(n => n >= 0 && n < parent.childCount).sort((a, b) => b - a).slice(0, Math.max(0, parent.childCount - keep));
  if (!drop.length) return 0;
  editor.commands.command(({ tr }) => {
    for (const n of drop) { const now = tr.doc.nodeAt(pos); if (!now || n >= now.childCount) continue; let at = pos + 1; for (let i = 0; i < n; i++) at += now.child(i).nodeSize; tr.delete(at, at + now.child(n).nodeSize); }
    return true;
  });
  return drop.length;
}

// Go fish: a family is four cards with the same name, so families are added, renamed and removed whole.

const fishRows = (items: readonly Pick<ActivityItem, 'match'>[], row: number) => items.flatMap((i, n) => (items[row] && sameSet(i, items[row]) ? [n] : []));
/** Typing on a family's name changes it on all four of its cards. */
export const fishRename = (items: readonly Pick<ActivityItem, 'match'>[], row: number, value: string): GridChange[] => fishRows(items, row).map(n => ({ row: n, key: 'match', value }));
/** A new family with a name and four cards to write on. Returns the row of its first card. */
export function addFishSet(editor: Editor, pos: number, items: readonly ActivityItem[]): number {
  const names = new Set(items.map(i => (i.match ?? '').trim().toLocaleLowerCase()));
  let n = fishSets(items).length + 1; while (names.has(`family ${n}`)) n++;
  applyGridAt(editor, pos, 'goFish', Array.from({ length: FISH_SETS.cards }, (_, i) => ({ row: items.length + i, key: 'match', value: `Family ${n}` })), FISH_SETS.cards);
  return items.length;
}
export const removeFishSet = (editor: Editor, pos: number, items: readonly ActivityItem[], row: number) => removeCardsAt(editor, pos, fishRows(items, row), FISH_SETS.cards);
/** A ready set in place of the families that are there. One undo brings them back. */
export const putFishSets = (editor: Editor, pos: number, cards: { title: string; match?: unknown }[]) => putCards(editor, pos, cards);
/** Other cards in place of the ones here, with the settings that go with them. What the computer said before goes too. */
export function putCards(editor: Editor, pos: number, cards: { title: string; match?: unknown }[], settings: Partial<ActivitySettings> = {}) {
  editor.commands.command(({ tr, state }) => {
    const node = tr.doc.nodeAt(pos); if (!node) return false;
    const { pickCard, paragraph } = state.schema.nodes;
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, settings: { ...node.attrs.settings, ...settings, sounds: [] } });
    tr.replaceWith(pos + 1, pos + node.nodeSize - 1, cards.map(x => pickCard.create({ activityItemId: newId(), title: x.title, match: String(x.match ?? '') }, paragraph.create(null, x.title ? state.schema.text(x.title) : null))));
    return true;
  });
}
