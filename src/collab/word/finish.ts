import { inWords } from '../../../functions/emoji/teaching.js';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

// The last step of a Word download (src/collab/export.ts): what the writer we use has no way to say. Comments with
// their replies, endnotes and text boxes are put into the finished file, as Word itself writes them.

export type Said = { name: string; text: string; at: number };
export type Commented = Said & { replies: Said[] };
export type Finish = {
  /** The threads anchored in the text, in the order of the numbers their marks carry. */
  comments: Commented[];
  endnotes: string[];
  /** Text boxes: their words stand between two marked paragraphs, `boxMark(i, …)`. */
  boxes: { w: number; h: number; fill: string }[];
};
/** Changes numbered from here are of a whole paragraph: its end came or went with its words. */
export const WHOLE = 500000;
export const boxMark = (i: number, end = false) => `\ue000box${end ? 'end' : ''}${i}\ue000`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', MC = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"', W14 = 'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing', A = 'http://schemas.openxmlformats.org/drawingml/2006/main', WPS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape';

export async function finishWord(blob: Blob, f: Finish): Promise<Blob> {
  const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const read = (p: string) => (zip[p] ? strFromU8(zip[p]) : ''), write = (p: string, s: string) => { zip[p] = strToU8(s); };
  // Entries for folders stop some services opening a file, and line spacing without its rule reads as an exact height
  // in some programs, which cuts pictures off.
  for (const p of Object.keys(zip)) {
    if (p.endsWith('/')) delete zip[p];
    else if (p === 'docProps/core.xml') write(p, inWords(read(p))); // the title
    else if (/^word\/[a-z]+\d*\.xml$/.test(p)) write(p, inWords(read(p)).replace(/<w:spacing [^>]*w:line="[^>]*>/g, (t) => (t.includes('w:lineRule') ? t : t.replace(/(w:line="[^"]*")/, '$1 w:lineRule="auto"'))));
  }
  const relate = (type: string, target: string) => { const p = 'word/_rels/document.xml.rels', x = read(p); if (!x.includes(`Target="${target}"`)) write(p, x.replace('</Relationships>', `<Relationship Id="rIdElt${target.replace(/\W/g, '')}" Type="${type}" Target="${target}"/></Relationships>`)); };
  const declare = (part: string, type: string) => { const p = '[Content_Types].xml', x = read(p); if (!x.includes(`PartName="${part}"`)) write(p, x.replace('</Types>', `<Override PartName="${part}" ContentType="${type}"/></Types>`)); };
  let doc = read('word/document.xml');

  let n = 600000;
  doc = doc.replace(/<w:p>(?:(?!<w:p[ >])[\s\S])*?<\/w:p>/g, (p) => {
    const c = /<w:(ins|del) [^>]*w:id="(5\d{5})"[^>]*>/.exec(p); if (!c) return p;
    const end = `<w:rPr>${c[0].replace(c[2], String(n++)).replace(/>$/, '/>')}</w:rPr>`;
    return p.includes('</w:pPr>') ? p.replace(/(<w:sectPr|<\/w:pPr>)/, end + '$1') : p.replace('<w:p>', `<w:p><w:pPr>${end}</w:pPr>`);
  });
  if (f.boxes.length) {
    const at = (mark: string) => { const i = doc.indexOf(mark); return i < 0 ? null : { from: Math.max(doc.lastIndexOf('<w:p>', i), doc.lastIndexOf('<w:p ', i)), to: doc.indexOf('</w:p>', i) + 6 }; };
    // The last first: a box can hold no other, but its place moves when an earlier one changes.
    for (let i = f.boxes.length - 1; i >= 0; i--) {
      const a = at(boxMark(i)), z = at(boxMark(i, true)), b = f.boxes[i];
      if (!a || !z) continue;
      const words = doc.slice(a.to, z.from) || '<w:p/>', cx = Math.round(b.w * 9525), cy = Math.round(b.h * 9525), id = 9000 + i;
      doc = doc.slice(0, a.from) + `<w:p><w:pPr><w:spacing w:before="120" w:after="200"/></w:pPr><w:r><mc:AlternateContent ${MC}><mc:Choice xmlns:wps="${WPS}" Requires="wps"><w:drawing><wp:inline xmlns:wp="${WP}" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Text box ${i + 1}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${A}"><a:graphicData uri="${WPS}"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${b.fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>${words}</w:txbxContent></wps:txbx><wps:bodyPr wrap="square" lIns="152400" tIns="114300" rIns="152400" bIns="114300" anchor="t"><a:spAutoFit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" id="_x0000_s${id}" type="#_x0000_t202" style="width:${Math.round(b.w * 0.75)}pt;height:${Math.round(b.h * 0.75)}pt" fillcolor="#${b.fill}" stroked="f"><v:textbox><w:txbxContent>${unmarked(words)}</w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>` + doc.slice(z.to);
    }
  }

  if (f.comments.length) {
    // Each reply has a number of its own, on the same words as the comment it answers.
    let next = f.comments.length;
    const order: { id: number; said: Said; para: string; up: string }[] = [], group = f.comments.map((c, i) => {
      const own = [i], para = hex(i);
      order.push({ id: i, said: c, para, up: '' });
      for (const r of c.replies) { order.push({ id: next, said: r, para: hex(next), up: para }); own.push(next++); }
      return own;
    });
    // Every run on the commented words was marked: one mark at the start and one at the end are what is wanted.
    group.forEach((own, i) => {
      const start = new RegExp(`<w:commentRangeStart w:id="${i}"/>`, 'g'), end = new RegExp(`<w:commentRangeEnd w:id="${i}"/><w:r>(?:(?!</w:r>).)*<w:commentReference w:id="${i}"/></w:r>`, 'g');
      let n = 0; const all = (doc.match(end) ?? []).length;
      doc = doc.replace(start, () => (n++ ? '' : own.map((k) => `<w:commentRangeStart w:id="${k}"/>`).join('')));
      n = 0;
      doc = doc.replace(end, () => (++n < all ? '' : own.map((k) => `<w:commentRangeEnd w:id="${k}"/><w:r><w:commentReference w:id="${k}"/></w:r>`).join('')));
    });
    const paras = (o: (typeof order)[number]) => o.said.text.split('\n').map((t, i, a) => `<w:p${i === a.length - 1 ? ` w14:paraId="${o.para}"` : ''}><w:r><w:t xml:space="preserve">${esc(inWords(t))}</w:t></w:r></w:p>`).join('');
    const initials = (name: string) => esc(name.split(/\s+/).map((x) => x[0] ?? '').join('').slice(0, 3));
    write('word/comments.xml', `${HEAD}<w:comments ${W} ${MC} ${W14} mc:Ignorable="w14">${order.map((o) => `<w:comment w:id="${o.id}" w:author="${esc(o.said.name)}" w:date="${new Date(o.said.at).toISOString().slice(0, 19)}Z" w:initials="${initials(o.said.name)}">${paras(o)}</w:comment>`).join('')}</w:comments>`);
    write('word/commentsExtended.xml', `${HEAD}<w15:commentsEx xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" ${MC} mc:Ignorable="w15">${order.map((o) => `<w15:commentEx w15:paraId="${o.para}"${o.up ? ` w15:paraIdParent="${o.up}"` : ''} w15:done="0"/>`).join('')}</w15:commentsEx>`);
    declare('/word/comments.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml');
    declare('/word/commentsExtended.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml');
    relate('http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments', 'comments.xml');
    relate('http://schemas.microsoft.com/office/2011/relationships/commentsExtended', 'commentsExtended.xml');
  }

  if (f.endnotes.length) {
    const line = (id: number, type: string, mark: string) => `<w:endnote w:type="${type}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${mark}/></w:r></w:p></w:endnote>`;
    write('word/endnotes.xml', `${HEAD}<w:endnotes ${W}>${line(-1, 'separator', 'separator')}${line(0, 'continuationSeparator', 'continuationSeparator')}${f.endnotes.map((t, i) => `<w:endnote w:id="${i + 1}">${t.split('\n').map((x, k) => `<w:p>${k ? '' : '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:endnoteRef/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>'}<w:r><w:t xml:space="preserve">${esc(inWords(x))}</w:t></w:r></w:p>`).join('')}</w:endnote>`).join('')}</w:endnotes>`);
    declare('/word/endnotes.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml');
    relate('http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes', 'endnotes.xml');
  }
  write('word/document.xml', doc);
  return new Blob([zipSync(zip, { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
// The copy for old programs carries no comments: each is marked once.
const unmarked = (x: string) => x.replace(/<w:commentRange(Start|End) [^>]*\/>|<w:r>(?:(?!<\/w:r>).)*<w:commentReference [^>]*\/><\/w:r>/g, '');
const hex = (n: number) => (0x10000000 + n).toString(16).toUpperCase();
