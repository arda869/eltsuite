// Word files in and out of Collab: opening a file keeps what is in it, and what goes out comes back the same.
// test/word-files.mjs opens this page and also checks the files it makes with other programs.
import '../src/collab/CollabDoc'; // first: the editor's parts import each other in this order
import { getSchema, type JSONContent } from '@tiptap/core';
import { DOMParser as PMParser } from '@tiptap/pm/model';
import { docxToHtml, NeedsPassword } from '../src/lib/docxImport';
import { DOC_NODES } from '../src/collab/docKit';
import { CommentMark, SuggestDel, SuggestIns } from '../src/collab/suggest';
import { FontStyle } from '../src/collab/fontStyle';
import { DocTab, DocumentIndent, DocumentSection, PageBreak } from '../src/collab/DocumentStructure';
import { packStart, runningFrom, unpackStart } from '../src/collab/word/start';
import { docxBlob, EXPORT_DEFAULT, exportForRole } from '../src/collab/export';
import { LAYOUT_DEFAULT, type Layout } from '../src/collab/documentLayout';
import { colorOf } from '../src/collab/people';
import type { Thread } from '../src/collab/Comments';
import { strFromU8, unzipSync } from 'fflate';
import { bare, richWordFile } from './word-files-fixture';

const status = document.querySelector('pre')!, results: string[] = [];
const assert = (value: unknown, message: string) => { if (!value) throw Error(message); results.push(message); };
export const schema = getSchema([...DOC_NODES, SuggestIns, SuggestDel, CommentMark, FontStyle, PageBreak, DocumentSection, DocumentIndent, DocTab]);
export const parse = (html: string) => { const d = PMParser.fromSchema(schema).parse(new DOMParser().parseFromString(html, 'text/html').body, { preserveWhitespace: 'full' }); d.check(); return d.toJSON() as JSONContent; };
const out = window as unknown as Record<string, unknown>;
const text = (n: JSONContent): string => (n.text ?? '') + (n.content ?? []).map(text).join('');
const flat = (n: JSONContent): JSONContent[] => [n, ...(n.content ?? []).flatMap(flat)];
out.docxToHtml = docxToHtml; out.parse = parse;
const b64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
try {
  const file = await richWordFile();
  out.__rich = await b64(file);
  const got = await docxToHtml(file, 'Market.docx'), doc = parse(got.html), all = flat(doc), { layout, running, comments } = got.start;
  out.__got = got; out.__doc = doc;
  const para = (words: string) => all.find((n) => ['paragraph', 'heading'].includes(n.type!) && text(n).startsWith(words))!;
  const run = (words: string) => all.find((n) => n.type === 'text' && n.text!.includes(words))!;
  const marked = (words: string, type: string) => { const m = run(words)?.marks?.find((x) => x.type === type); return m && (m.attrs ?? {}); };

  assert(got.title === 'A walk to the market' && para('A walk').type === 'heading', 'The title names the document and stays on the page');
  assert(layout.font === 'Georgia' && layout.pt === 11 && layout.lineSpacing === 1.15, 'The font, size and line spacing of the text');
  assert(JSON.stringify(layout.margin) === JSON.stringify({ top: 76, bottom: 95, left: 132, right: 113 }), 'Each margin');
  assert(layout.headerDistance === 38 && layout.footerDistance === 45 && layout.pageNumberStart === 3 && layout.numberFormat === 'i', 'Where headers and footers sit, and how pages are numbered');
  assert(layout.styles?.h1?.family === 'Verdana' && layout.styles.h1.pt === 26 && layout.styles.h2?.pt === 16 && layout.styles.h2.color === '#c00000', 'How headings look');
  assert(para('Before you read').attrs!.level === 2, 'Headings come one level under a title');
  assert(marked('picture', 'bold') !== undefined && marked('key words', 'highlight')?.color === 'yellow' && marked('red ink', 'textColor')?.color, 'Bold, highlights from a style, and colours');
  assert(marked('big letters', 'fontStyle')?.family === 'Arial' && Number(marked('big letters', 'fontStyle')?.pt) === 18, 'Fonts and sizes');
  const set = para('A paragraph set in').attrs!;
  assert(set.spaceBefore === 12 && set.spaceAfter === 0 && Number(set.lineHeight) === 2, 'Space above, no space below, and line spacing');
  assert(set.indentPx === 48 && set.firstLine === 24 && set.indentRight === 24, 'Indents: left, right and first line');
  assert(para('Blue, bold').attrs!.textAlign === 'center' && marked('Blue, bold', 'bold') !== undefined && marked('Blue, bold', 'textColor'), 'A style based on another style');
  assert(all.filter((n) => n.type === 'footnote').map((n) => `${n.attrs!.kind}: ${n.attrs!.text}`).join(' | ') === 'foot: From the city guide. | end: Asides come last.', 'Footnotes and endnotes');
  const thread = comments[0];
  assert(comments.length === 1 && thread.name === 'Marta Silva' && thread.at === Date.parse('2026-11-01T10:00:00Z') && thread.replies[0].name === 'Tom Reed' && thread.quote === 'Is this the right word', 'Comments with authors, dates and replies');
  assert(marked('Is this the right word', 'comment')?.id === thread.id && !marked(' for B1', 'comment'), 'Comments are on the right words');
  assert(marked('goed', 'suggestDel')?.name === 'Marta Silva' && marked('went', 'suggestIns')?.name === 'Marta Silva', 'Tracked changes are suggestions');
  const lists = doc.content!.filter((n) => ['orderedList', 'bulletList'].includes(n.type!));
  assert(lists.length === 4 && lists[0].content!.length === 2 && flat(lists[0]).some((n) => n.attrs?.listType === 'a'), 'Lists inside lists');
  assert(lists[1].attrs!.start === 3 && lists[2].attrs!.start === 5, 'Lists that go on, and lists that start again');
  assert(all.some((n) => n.type === 'blockquote' && text(n) === 'Read this aloud.'), 'Quotes');
  assert(marked('the guide', 'link')?.href === 'https://example.com/guide?a=1&b=2' && !marked('no script', 'link'), 'Links to the web, and no others');
  assert(all.some((n) => n.type === 'docTab') && layout.tabs?.[0] === 302, 'Tabs and tab stops');
  const table = all.find((n) => n.type === 'table')!, rows = table.content!;
  assert(rows[0].content![0].type === 'tableHeader' && rows[0].content![0].attrs!.bg === '#5b9bd5' && text(rows[1]) === 'MondayEveryone reads', 'A table with its heading row');
  assert(rows[1].content![1].attrs!.colspan === 2 && rows[2].content![0].attrs!.rowspan === 2 && rows[2].content![1].attrs!.bg === '#ffe699' && rows[1].content![0].attrs!.bg === '#deeaf6' && !rows[2].content![0].attrs!.bg, 'Merged cells, banded rows and cell colours');
  assert(/#9cc2e5/.test(JSON.stringify(rows[1].content![0].attrs)), 'Table lines from its style');
  const pic = all.find((n) => n.type === 'picture')!;
  assert(pic.attrs!.alt === 'A green door' && /^data:image/.test(pic.attrs!.src), 'Pictures with their descriptions');
  assert(all.some((n) => n.type === 'textBox' && text(n) === 'Words in a box') && (JSON.stringify(doc).match(/Words in a box/g) ?? []).length === 1, 'Text boxes, once');
  assert(para('New page here').attrs!.breakBefore === true || JSON.stringify(para('New page here').attrs).includes('reak'), 'Paragraphs that start a page');
  const sec = all.find((n) => n.type === 'docSection')!;
  assert(sec.attrs!.columns === 2 && sec.attrs!.newPage && sec.attrs!.orientation === 'landscape' && text(sec).startsWith('Two columns now'), 'Sections, their columns and which way the page is');
  assert(/City English/.test(running.header) && /First page only/.test(running.headerFirst) && layout.firstDifferent && running[`${sec.attrs!.headerId}:header`].includes('Part two'), 'Headers: the first page’s and each section’s');
  const heads = await runningFrom(running), foot = flat(heads.footer as JSONContent);
  assert(foot.filter((n) => n.type === 'runField').map((n) => n.attrs!.kind).join() === 'page,pages' && !/[39]/.test(text(heads.footer as JSONContent)), 'Page number fields stay fields');
  assert(foot.find((n) => n.type === 'runField')!.attrs!.fmt?.includes('bold'), 'A field keeps its own look');
  assert(flat(heads.header as JSONContent).filter((n) => n.type === 'docTab').length === 2, 'Header words on the left and right');
  const again = unpackStart(packStart(got.html, got.start));
  assert(again.html === got.html && JSON.stringify(again.start) === JSON.stringify(got.start) && unpackStart('<p>Hi</p>').start === null, 'What a document starts with travels with its text');

  // Out again and back in: nothing is lost on the way.
  const threads = Object.fromEntries(comments.map((c) => [c.id, { by: 'x', name: c.name, color: '', text: c.text, at: c.at, quote: c.quote, r: Object.fromEntries(c.replies.map((x, i) => ['r' + i, { by: 'x', color: '', ...x }])) } as Thread]));
  const whole = { ...LAYOUT_DEFAULT, ...layout, running: heads } as Layout, opts = { ...EXPORT_DEFAULT, layout: whole, review: { threads } };
  const made = await docxBlob(structuredClone(doc), got.title, opts); out.__made = await b64(made);
  const back = await docxToHtml(made, 'Market.docx'); out.__back = back;
  // Pictures are written again on the way in, so only that there is one is compared (a cropped one is
  // cut for good); and a short line before a table or
  // list is kept with it in the file, as the page keeps it (keepNext).
  const settle = (n: JSONContent): JSONContent => ({ ...n, ...(n.attrs ? { attrs: { ...n.attrs, ...(n.attrs.src ? { src: 'picture' } : {}), ...(n.attrs.crop ? { crop: '', ar: 0 } : {}), ...('keepNext' in n.attrs ? { keepNext: null } : {}) } } : {}), ...(n.marks ? { marks: [...n.marks].sort((a, b) => a.type.localeCompare(b.type)) } : {}), ...(n.content ? { content: n.content.map(settle) } : {}) });
  const differs = (a: unknown, b: unknown, at = ''): string => {
    if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differs((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}/${k}`); if (d) return d; } return ''; }
    return a === b ? '' : `${at}: ${JSON.stringify(a)?.slice(0, 300)} became ${JSON.stringify(b)?.slice(0, 300)}`;
  };
  const same = (a: unknown, b: unknown, what: string) => { const d = differs(a, b); assert(!d, what + (d ? ' – ' + d : '')); };
  same(settle(doc), settle(parse(back.html)), 'Out to Word and back: the document is the same');
  same(layout, back.start.layout, 'Its page and styles are the same');
  same(running, back.start.running, 'Its headers and footers are the same');
  same(comments, back.start.comments, 'Its comments and replies are the same');
  assert(!back.lost.length, 'And nothing is named as lost: ' + back.lost.join());

  // One written here, with what Collab has of its own.
  const P = (x: string, a = '') => `<p${a}>${x}</p>`, cut = flat(doc).find((n) => n.type === 'picture')!.attrs!.src;
  const change = (tag: string, words: string) => `<${tag} data-s="" block="true" by="word:Ana" name="Ana" color="${colorOf('word:Ana')}">${words}</${tag}>`;
  const ours = parse([
    '<h1>Ours</h1><nav data-toc=""></nav><h2>Part <em>one</em></h2>',
    P('Raised<sup>2</sup> and lowered<sub>2</sub>, <u>under</u>, <s>out</s>, <mark data-color="green">green</mark>, <span data-tc="red">ink</span>.<br>A new line.'),
    `<ul data-type="taskList"><li data-type="taskItem" data-checked="true">${P('Done')}<ul data-type="taskList"><li data-type="taskItem" data-checked="false">${P('Part of it')}</li></ul></li><li data-type="taskItem" data-checked="false">${P('To do')}${P('More about it')}</li></ul>`,
    `<blockquote>${P('One')}${P('Two', ' style="text-align:right"')}</blockquote><hr>`,
    `<ol type="A" start="3"><li>${P('Third')}${P('Still third')}<ul><li>${P('Dot')}</li></ul></li><li>${P('Fourth')}</li></ol><ol><li>${P('Another list')}</li></ol>`,
    `<table><tbody><tr><th>${P('Head')}</th><th>${P('Two')}</th></tr><tr><td>${P('Cell')}<ul><li>${P('In a cell')}</li></ul></td><td>${P('Plain')}</td></tr></tbody></table>`,
    P('After the table'), '<div data-doc-page-break=""></div>',
    P(`Words and <img src="${cut}" alt="Cut" w="120" crop="0.1 0.1 0.5 0.5" ar="1.5"> a cropped picture.`),
    `<div data-text-box="" style="box" tone="sky">${P('In <strong>a</strong> box')}<ul><li>${P('With a list')}</li></ul></div>`,
    P('Far in', ' data-indent-px="96" data-first-line="-24"'), P('Kept', ' data-keep-next="true"'), P('Loose', ' style="line-height:1.8"'),
    P(change('ins', 'A paragraph that came')), P(change('del', 'One that went')), P('And the end'),
  ].join('')), oursOut = await docxBlob(structuredClone(ours), 'Ours', { ...EXPORT_DEFAULT, layout: { ...LAYOUT_DEFAULT, paged: true } as Layout, review: { threads: {} } });
  out.__ours = await b64(oursOut);
  const oursBack = await docxToHtml(oursOut, 'Ours.docx'); out.__oursBack = oursBack;
  same(settle(ours), settle(parse(oursBack.html)), 'A document made here comes back from Word the same');
  assert(!oursBack.lost.length, 'With nothing lost: ' + oursBack.lost.join());

  // A clean copy has none of it, and neither does anyone get it who may not see it.
  const names = /Marta|Tom Reed|too hard|goed|w:ins |w:del |commentRange/;
  const open = async (b: Blob) => Object.entries(unzipSync(new Uint8Array(await b.arrayBuffer()))).filter(([k]) => /xml|rels/.test(k)).map(([, v]) => strFromU8(v)).join('\n');
  const clean = await open(await docxBlob(structuredClone(doc), got.title, { ...opts, review: undefined }));
  assert(!names.test(clean) && clean.includes('went'), 'A clean copy has suggestions as if accepted, and no comments');
  assert(!names.test(await open(await docxBlob(structuredClone(doc), got.title, exportForRole(opts, false)))), 'Someone who can only read gets a clean copy, whatever was asked for');
  const learner = await open(await docxBlob(structuredClone(doc), got.title, exportForRole(opts, false, true)));
  assert(names.test(learner), 'A learner who can comment can keep them');
  const done = { ...threads[comments[0].id], resolved: true } as Thread;
  assert(!/too hard/.test(await open(await docxBlob(structuredClone(doc), got.title, { ...opts, review: { threads: { [comments[0].id]: done } } }))), 'Finished comments stay out of the file');

  // The same document saved by another program (LibreOffice), which writes much of it another way.
  const lo = await docxToHtml(await (await fetch('/test/fixtures/saved-elsewhere.docx')).blob()), loDoc = parse(lo.html);
  out.__lo = lo;
  const loAll = flat(loDoc), count = (type: string) => loAll.filter((n) => n.type === type).length;
  assert(count('footnote') === 2 && count('table') === 1 && count('picture') === 1 && count('docSection') >= 1 && lo.start.comments.length === 1 && lo.start.comments[0].replies.length === 1 && /data-run-field="page"/.test(JSON.stringify(lo.start.running).replace(/\\/g, '')), 'The same from a file another program saved');
  assert(['suggestIns', 'suggestDel'].every((m) => loAll.some((n) => n.marks?.some((x) => x.type === m))), 'And its tracked changes');

  // Files that aren’t what they seem.
  const refuses = async (b: Blob, why: string) => { let ok = false; try { await docxToHtml(b); } catch { ok = true; } assert(ok, why); };
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  await refuses(bare(`<!DOCTYPE x [<!ENTITY a "aaaa">]><w:document ${W}><w:body><w:p><w:r><w:t>&a;</w:t></w:r></w:p></w:body></w:document>`), 'A file that defines entities isn’t opened');
  await refuses(bare('<w:document ' + W + '><w:body>' + ' '.repeat(80 * 1024 * 1024) + '</w:body></w:document>'), 'A file that opens to something huge isn’t opened');
  await refuses(new Blob(['not a zip']), 'Something that isn’t a Word file isn’t opened');
  const sly = await docxToHtml(bare(`<w:document ${W}><w:body><w:p><w:r><w:t>&lt;img src=x onerror=alert(1)&gt;</w:t></w:r></w:p></w:body></w:document>`));
  assert(!/<img/.test(sly.html), 'Text that looks like code stays text');
  await docxToHtml(new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])])).then(() => assert(false, 'locked'), (e) => assert(e instanceof NeedsPassword, 'A file with a password says so'));
  status.textContent = 'PASS\n' + results.join('\n');
  document.documentElement.dataset.result = 'pass';
} catch (error) {
  status.textContent = 'FAIL\n' + (error instanceof Error ? error.stack : String(error)) + '\nPassed so far:\n' + results.join('\n');
  document.documentElement.dataset.result = 'fail';
}
