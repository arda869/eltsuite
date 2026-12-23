// Passwords on Word and PDF files: locked here, opened here again and (test/word-files.mjs) by other programs.
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { jsPDF } from 'jspdf';
import '../src/collab/CollabDoc';
import { docxToHtml } from '../src/lib/docxImport';
import { aes } from '../src/collab/word/aes';
import { readCompound, writeCompound } from '../src/collab/word/cfb';
import { isLocked, lockWord, openWord, WrongPassword } from '../src/collab/word/office';
import { lockPdf } from '../src/collab/word/pdfLock';
import { richWordFile } from './word-files-fixture';

const status = document.querySelector('pre')!, results: string[] = [];
const assert = (value: unknown, message: string) => { if (!value) throw Error(message); results.push(message); };
const out = window as unknown as Record<string, unknown>;
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16)), same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const PASS = 'Grün 42 – café';
try {
  // AES against the published test values (FIPS 197, SP 800-38A).
  const k = await aes(hex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'));
  assert(same(await k.block(hex('00112233445566778899aabbccddeeff')), hex('8ea2b7ca516745bfeafc49904b496089')), 'AES of one block gives the published answer');
  const c = await aes(hex('603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4')), iv = hex('000102030405060708090a0b0c0d0e0f'), plain = hex('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51');
  const enc = await c.cbc(plain, iv);
  assert(same(enc, hex('f58c4c04d6e5f1ba779eabfb5f7bfbd69cfc4e967edb808d679f777bc6702c7d')) && same(await c.open(enc, iv), plain), 'AES of many blocks gives the published answer, both ways');

  // The container, with streams small and large, and long enough to need more tables.
  for (const size of [0, 1, 63, 64, 4095, 4096, 70000, 8_200_000]) {
    const big = new Uint8Array(size).map((_, i) => (i * 31) & 255), files = readCompound(writeCompound({ A: big, '\x06Dir': { Inner: { x: hex('0102') }, b: big.slice(0, 100) } }));
    if (!same(files.get('A')!, big) || !same(files.get('\x06Dir/Inner/x')!, hex('0102')) || !same(files.get('\x06Dir/b')!, big.slice(0, 100))) throw Error('container of ' + size);
  }
  results.push('The container keeps files of every size');

  const word = await bytes(await richWordFile()), from = performance.now(), locked = await bytes(await lockWord(word, PASS));
  results.push(`(a Word file is locked in ${Math.round(performance.now() - from)} ms)`);
  out.__lockedDocx = b64(locked);
  assert(isLocked(locked) && !isLocked(word), 'A locked Word file says it is locked');
  assert(!new TextDecoder('latin1').decode(locked).includes('PK\x03\x04') && !new TextDecoder('latin1').decode(locked).includes('word/document.xml'), 'Nothing of the document can be read in the locked file');
  assert(same(await bytes(await openWord(locked, PASS)), word), 'The right password opens it, exactly as it was');
  for (const wrong of ['', 'grün 42 – café', PASS + ' ']) { let e: unknown; try { await openWord(locked, wrong); } catch (x) { e = x; } if (!(e instanceof WrongPassword)) throw Error('wrong password: ' + wrong); }
  results.push('A wrong password never does');
  const twice = await bytes(await lockWord(word, PASS)); assert(!same(twice, locked), 'Locking twice never gives the same file');
  const hurt = locked.slice(); const at = Math.floor(locked.length * 0.6); hurt[at] ^= 1; let told = false; try { await openWord(hurt, PASS); } catch { told = true; }
  assert(told, 'A changed file is noticed');

  // The older way (Word 2007), made by LibreOffice with the same password.
  const old = await bytes(await (await fetch('/test/fixtures/locked-standard.docx')).blob()), inside = await bytes(await openWord(old, PASS));
  assert(isLocked(old) && inside[0] === 0x50 && inside[1] === 0x4b && (await docxToHtml(new Blob([inside]))).html.includes('Before you read'), 'A file locked the older way opens too');
  let no: unknown; try { await openWord(old, 'x'); } catch (x) { no = x; } assert(no instanceof WrongPassword, 'And not with a wrong password');

  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica); doc.setTitle('Secret title'); doc.addPage().drawText('Words that need a password', { x: 60, y: 600, font, size: 18 }); doc.addPage().drawText('Page two', { x: 60, y: 600, font });
  const js = new jsPDF(); js.text('Made with the other tool', 20, 20); js.setProperties({ title: 'Jay' });
  for (const [name, pdf] of [['pdf1', await doc.save({ useObjectStreams: false })], ['pdf2', await doc.save()], ['pdf3', new Uint8Array(js.output('arraybuffer'))]] as const) {
    const l = await lockPdf(pdf, PASS), raw = new TextDecoder('latin1').decode(l);
    out['__' + name] = b64(l);
    assert(/\/Encrypt/.test(raw) && !raw.includes('Secret title') && !raw.includes('Helvetica-secret'), `${name}: a locked PDF shows none of its words`);
  }
  status.textContent = 'PASS\n' + results.join('\n');
  document.documentElement.dataset.result = 'pass';
} catch (error) {
  status.textContent = 'FAIL\n' + (error instanceof Error ? error.stack : String(error)) + '\nPassed so far:\n' + results.join('\n');
  document.documentElement.dataset.result = 'fail';
}
