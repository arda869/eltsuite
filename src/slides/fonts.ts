// The lesson's own fonts inside a PowerPoint file, as other programs put them there: each cut the slides use is an
// embedded font of the presentation (ECMA-376, embeddedFontLst). Our cuts are in public/fonts/slides, all with open
// licences, made by scripts/slide-fonts.py.
import type { Deck, El, TR } from './deck';
import { FACE_NAME, type Face } from './metrics';

/** Whether slides are written in the lesson's own fonts and carry them. Off until it is proven in PowerPoint: without
 * it a file names Georgia, Arial and Segoe Print, which are close to ours in width and on most computers. */
export const EMBED_FONTS = false;

/** The cuts there are of each font, as they are named in public/fonts/slides. */
const FILES: Partial<Record<Face, { file: string; cuts: Cut[] }>> = {
  fraunces: { file: 'Fraunces', cuts: ['Regular', 'Bold', 'Italic'] }, karla: { file: 'Karla', cuts: ['Regular', 'Bold', 'Italic'] },
  kalam: { file: 'Kalam', cuts: ['Regular', 'Bold'] }, atkinson: { file: 'AtkinsonHyperlegible', cuts: ['Regular', 'Bold', 'Italic'] },
};
type Cut = 'Regular' | 'Bold' | 'Italic';
const TAG: Record<Cut, string> = { Regular: 'regular', Bold: 'bold', Italic: 'italic' };

const runsIn = (el: El): TR[] => (el.k === 'text' ? el.paras : el.k === 'table' ? el.cells.flatMap((c) => c.paras) : []).flatMap((p) => p.runs);
/** Our own fonts that the slides use, with the cuts they need. A font always has its plain cut. */
function used(deck: Deck): Map<Face, Set<Cut>> {
  const out = new Map<Face, Set<Cut>>();
  for (const r of deck.slides.flatMap((s) => s.els.flatMap(runsIn))) {
    const has = FILES[r.face];
    if (!has) continue;
    const cuts = out.get(r.face) ?? out.set(r.face, new Set(['Regular'])).get(r.face)!;
    if (r.bold && has.cuts.includes('Bold')) cuts.add('Bold');
    if (r.italic && !r.bold && has.cuts.includes('Italic')) cuts.add('Italic');
  }
  return out;
}

/** A TrueType font as PowerPoint keeps it: the font as it is, after a header that says what it is (EOT 2.1). */
export function fontData(ttf: Uint8Array): Uint8Array {
  const font = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength), tables = new Map<string, number>();
  for (let i = 0; i < font.getUint16(4); i++) { const at = 12 + i * 16; tables.set(String.fromCharCode(...ttf.subarray(at, at + 4)), font.getUint32(at + 8)); }
  const os2 = tables.get('OS/2')!, head = tables.get('head')!, name = tables.get('name')!;
  // A name of the font in Windows' own letters, turned round to the order this header has them in.
  const named = (id: number) => { const n = font.getUint16(name + 2), from = name + font.getUint16(name + 4); for (let i = 0; i < n; i++) { const at = name + 6 + i * 12; if (font.getUint16(at) === 3 && font.getUint16(at + 6) === id) { const s = ttf.slice(from + font.getUint16(at + 10), from + font.getUint16(at + 10) + font.getUint16(at + 8)); for (let k = 0; k < s.length; k += 2) [s[k], s[k + 1]] = [s[k + 1], s[k]]; return s; } } return new Uint8Array(); };
  const names = [1, 2, 5, 4].map(named), size = 82 + names.reduce((n, s) => n + 4 + s.length, 0) + 2;
  const out = new Uint8Array(size + ttf.length), v = new DataView(out.buffer);
  v.setUint32(0, out.length, true); v.setUint32(4, ttf.length, true); v.setUint32(8, 0x00020001, true); v.setUint32(12, 0, true);
  out.set(ttf.subarray(os2 + 32, os2 + 42), 16);
  out[26] = 1; out[27] = font.getUint16(os2 + 62) & 1;
  v.setUint32(28, font.getUint16(os2 + 4), true); v.setUint16(32, font.getUint16(os2 + 8), true); v.setUint16(34, 0x504c, true);
  [42, 46, 50, 54].forEach((at, i) => v.setUint32(36 + i * 4, font.getUint32(os2 + at), true));
  [78, 82].forEach((at, i) => v.setUint32(52 + i * 4, font.getUint16(os2) ? font.getUint32(os2 + at) : 0, true));
  v.setUint32(60, font.getUint32(head + 8), true);
  let at = 82;
  for (const s of names) { v.setUint16(at, s.length, true); out.set(s, at + 2); at += 4 + s.length; }
  v.setUint16(at, 0, true);
  out.set(ttf, size);
  return out;
}

/** Puts the fonts the slides are written in into the file. A file that names none of ours is left as it is. */
export async function embedFonts(files: Record<string, Uint8Array>, deck: Deck): Promise<void> {
  const fonts = used(deck);
  if (!fonts.size) return;
  const read = (name: string) => new TextDecoder().decode(files[name]), save = (name: string, text: string) => { files[name] = new TextEncoder().encode(text); };
  let list = '', links = '', n = 0;
  for (const [face, cuts] of fonts) {
    const own = FILES[face]!;
    let parts = '';
    for (const cut of own.cuts.filter((c) => cuts.has(c))) {
      const got = await fetch(`/fonts/slides/${own.file}-${cut}.ttf`);
      if (!got.ok) throw Error(`The font ${own.file} ${cut} isn’t there.`);
      files[`ppt/fonts/font${++n}.fntdata`] = fontData(new Uint8Array(await got.arrayBuffer()));
      links += `<Relationship Id="rIdFont${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/font${n}.fntdata"/>`;
      parts += `<p:${TAG[cut]} r:id="rIdFont${n}"/>`;
    }
    list += `<p:embeddedFont><p:font typeface="${FACE_NAME[face]}"/>${parts}</p:embeddedFont>`;
  }
  save('ppt/presentation.xml', read('ppt/presentation.xml').replace(/<p:presentation /, '<p:presentation embedTrueTypeFonts="1" ').replace(/(<p:notesSz [^>]*\/>)/, `$1<p:embeddedFontLst>${list}</p:embeddedFontLst>`));
  save('ppt/_rels/presentation.xml.rels', read('ppt/_rels/presentation.xml.rels').replace('</Relationships>', links + '</Relationships>'));
  save('[Content_Types].xml', read('[Content_Types].xml').replace(/<Default /, '<Default Extension="fntdata" ContentType="application/x-fontdata"/><Default '));
}
