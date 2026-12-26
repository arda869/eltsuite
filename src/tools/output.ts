import { figureDataUrl } from '../figures/FigureCanvas';
import type { Figure } from '../figures/figures';
import { tell } from '../lib/ask';
import { saveBlob } from '../lib/worksheet';
import type { ToolContent, ToolKind } from './model';
import { taskFrom } from './toLesson';

// A tool's file on paper, and a map or a chart as a picture.

/** The worksheet it prints as: the same as a lesson with only this task in it. */
export async function toolSheet(docId: string, kind: ToolKind, title: string, tool: ToolContent, accent: string): Promise<string> {
  const [{ flattenWithSections }, { sheetPictures, sheetSounds }, { worksheetHtml }] = await Promise.all([import('../lib/worksheet'), import('../lib/sheetMedia'), import('../lib/worksheetHtml')]);
  const { nodeId: _n, ...task } = await taskFrom(kind, title, tool, 'look', undefined, async () => []); // there is nothing to listen to on paper
  const items = flattenWithSections([{ kind: 'task', ...task, title: '', instructions: kind === 'map' || kind === 'chart' ? '' : task.instructions }]);
  const space = 'doc:' + docId, [media, sounds] = await Promise.all([sheetPictures(space, items), sheetSounds(space, items)]);
  return worksheetHtml(title, items, { header: true, key: false, qr: false, paper: 'A4', columns: 1, accent, origin: location.origin, media, sounds });
}
export async function printTool(...what: Parameters<typeof toolSheet>) {
  // The window opens in the press itself, then it is filled.
  const w = window.open('', '_blank');
  if (!w) return void tell('Your browser blocked the print window. Allow pop-ups for this site, then choose Print again.');
  try {
    const html = await toolSheet(...what);
    (w as unknown as { __autoPrint: boolean }).__autoPrint = true;
    w.document.write(html); w.document.close(); w.focus();
  } catch (e) { console.error(e); w.close(); void tell('We couldn’t print that just now. Check your connection and try again.'); }
}
export async function downloadFigure(figure: Figure, title: string) {
  try { saveBlob(`${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || figure.kind}.png`, await (await fetch(figureDataUrl(figure))).blob()); }
  catch (e) { console.error(e); void tell('We couldn’t make the picture just now. Try again.'); }
}
