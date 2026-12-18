// SOW-010: the first-build worksheet's Word, print and PDF files keep the same page-break rules as
// the editor: keep with next, keep lines together, rows never split and table heading rows repeat.
// test/collab-word-ui.mjs opens this page and reads the PDF and the print page it leaves behind.
import { docxBlob, docBodyHtml, printDoc, EXPORT_DEFAULT } from '../src/collab/export';
import { LAYOUT_DEFAULT } from '../src/collab/documentLayout';
import { htmlToPdf } from '../src/lib/folderExport';
import { unzipSync, strFromU8 } from 'fflate';
import { worksheet, INSTRUCTION } from './collab-word-worksheet.mjs';

const status = document.querySelector('pre')!;
const results: string[] = [];
const assert = (value: unknown, message: string) => { if (!value) throw Error(message); results.push(message); };
const out = window as unknown as { __pdf?: string; __print?: string };
try {
  const json = worksheet();
  const layout = { ...LAYOUT_DEFAULT, paged: true };
  const opts = { ...EXPORT_DEFAULT, title: false, pageNumbers: false, layout };

  // Word: the instruction keeps with its table, headings keep with next, rows don't split and the
  // heading row repeats.
  const zip = unzipSync(new Uint8Array(await (await docxBlob(json, 'Weekend market', opts)).arrayBuffer()));
  const xml = strFromU8(zip['word/document.xml']);
  // The paragraph's settings: from its start to its text.
  const para = (text: string) => { const at = xml.indexOf(text); return xml.slice(Math.max(xml.lastIndexOf('<w:p>', at), xml.lastIndexOf('<w:p ', at)), at); };
  assert(para(INSTRUCTION).includes('<w:keepNext/>'), 'Word: the instruction keeps with the table after it');
  assert(para('Exercise 1').includes('<w:keepNext/>'), 'Word: a heading keeps with the next paragraph');
  assert(para(INSTRUCTION).includes('<w:keepLines/>'), 'Word: lines of a paragraph stay together');
  assert(/<w:tblHeader\/>/.test(xml), 'Word: the table heading row repeats on each page');
  assert((xml.match(/<w:cantSplit\/>/g) ?? []).length === json.content[6].content!.length, 'Word: no table row splits across pages');
  assert((xml.match(/<w:tblHeader\/>/g) ?? []).length === 1, 'Word: only the heading row repeats');

  // Print: the same rules as CSS, and the heading row in <thead>.
  const html = docBodyHtml(json, 'Weekend market', opts);
  assert(/<thead>[\s\S]*Word[\s\S]*<\/thead>/.test(html), 'Print and PDF: the heading row is a table head');
  assert(new RegExp(`data-keep-next="true"[^>]*>${INSTRUCTION.slice(0, 20)}`).test(html), 'Print and PDF: the instruction is marked to keep with the table');
  let printed = '';
  const open = window.open;
  window.open = (() => ({ document: { write: (s: string) => { printed += s; }, close: () => {} } })) as unknown as typeof window.open;
  try { await printDoc(json, 'Weekend market', opts); } finally { window.open = open; }
  assert(printed.includes('thead { display: table-header-group; }'), 'Print: heading rows repeat on each printed page');
  assert(/\[data-keep-next="true"\] \{ break-after: avoid; \}/.test(printed), 'Print: keep with next is kept');
  assert(printed.includes('break-inside: avoid'), 'Print: paragraphs and rows are not split');
  out.__print = printed.replace(/<script>[\s\S]*?<\/script>/g, '');

  // PDF: laid out with the same page-break rules as Pages view.
  const pdf = await htmlToPdf(html, null, layout, 'Weekend market');
  let bin = '';
  pdf.forEach((b) => { bin += String.fromCharCode(b); });
  out.__pdf = btoa(bin);
  assert((new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g) ?? []).length === 2, 'PDF: the worksheet is two pages');
  status.textContent = 'PASS\n' + results.join('\n');
  document.documentElement.dataset.result = 'pass';
} catch (error) {
  status.textContent = 'FAIL\n' + (error instanceof Error ? error.stack : String(error)) + '\nPassed so far:\n' + results.join('\n');
  document.documentElement.dataset.result = 'fail';
}
