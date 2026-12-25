import { dominoTiles, plainText, type ActivityConfig, type ActivityItem } from './model';

// The answers an activity prints in the teacher's answer key, for the kinds whose learner pages print none.
// The word games, tiles and Snap have theirs in gameModel.ts, tiles.ts and snap.ts.
const said = (item: ActivityItem | undefined, side: 'a' | 'b' = 'a') => !item ? '' : side === 'a' ? item.title.trim() || plainText(item.content).trim() || item.picture?.alt?.trim() || '' : item.match?.trim() || item.matchPicture?.alt?.trim() || '';
/** Where a difference with no name is in the picture, in words. */
const placeOf = (x: number, y: number) => { const row = y < 34 ? 'top' : y > 66 ? 'bottom' : '', col = x < 34 ? 'left' : x > 66 ? 'right' : ''; return [row, col].filter(Boolean).join(' ') || 'middle'; };
/** A tick-box answer is kept as a list, or as choices with a semicolon between them. */
const accepted = (item: ActivityItem) => (item.accepted ?? []).map(v => v.trim()).filter(Boolean).map(v => {
  if (item.fieldKind !== 'tick') return v;
  try { const list: unknown = JSON.parse(v); if (Array.isArray(list)) return list.join(' + '); } catch { /* typed with semicolons */ }
  return v.split(';').map(x => x.trim()).filter(Boolean).join(' + ');
});

export function activityAnswerKey(c: ActivityConfig): { label: string; text: string }[] {
  const one = (label: string, parts: string[], between = '; ') => parts.some(Boolean) ? [{ label, text: parts.filter(Boolean).join(between) }] : [];
  switch (c.kind) {
    case 'languageMaze': return one('The way out', (c.settings.mazePath ?? []).map(id => said(c.items.find(item => item.id === id))), ' → ');
    case 'logicGrid': return one(c.settings.formTitle?.trim() || 'Matches', (c.settings.logicSolution ?? []).map((col, row) => { const a = c.settings.logicRows?.[row], b = c.settings.logicColumns?.[col]; return a && b ? `${a} – ${b}` : ''; }));
    case 'sealedBids': return c.items.flatMap((item, n) => !item.verdict ? [] : [{ label: `Sentence ${n + 1}`, text: item.verdict === 'correct' ? 'Correct' : `Incorrect${item.correction?.trim() ? `: ${item.correction.trim()}` : ''}` }]);
    case 'spot': return one('Differences', (c.settings.differences ?? []).map((d, n) => `${n + 1} ${d.label?.trim() || placeOf(d.x, d.y)}`));
    // The strips are printed mixed up, and the cards and tiles are cut out: the key has the order, the pairs and the line.
    case 'strips': return one('The right order', c.items.map((item, n) => said(item) && `${n + 1} ${said(item)}`), ' ');
    case 'memory': return one('Pairs', c.items.map(item => said(item) && said(item, 'b') ? `${said(item)} – ${said(item, 'b')}` : ''));
    case 'dominoes': { const word = (text: string, picture?: { alt?: string }) => text.trim() || picture?.alt?.trim() || ''; return one('The line', dominoTiles(c.items).map(t => `${word(t.left, t.leftPicture)} | ${word(t.right, t.rightPicture)}`), ' → '); }
    case 'findPartner': return one('Partners', c.items.map(item => said(item) && said(item, 'b') ? `${said(item)} – ${said(item, 'b')}` : ''));
    case 'formFill': return c.items.flatMap(item => { const right = accepted(item); return right.length ? [{ label: item.title.trim() || 'Answer', text: right.join(' / ') }] : []; });
  }
  return [];
}
