// How often the pronunciation rules agree with a teacher, on real recordings. It runs the speech service and our rules
// (functions/pronunciation) and changes nothing in the live app. Run from the functions folder:
//
//   cd functions && ELT_AZURE_SPEECH_KEY=… ELT_AZURE_SPEECH_REGION=… \
//     node ../scripts/pronunciation-check.mjs --recordings ./voices --judgements ./voices.csv --keep ./replies
//
// The recordings are WAV files, thirty seconds at most, from people who agreed to this use. Keep them out of the repository.
// The table has one row for each thing a teacher listened for:
//
//   recording,sentence,word,area,teacher,other,syllable
//   mia-1.wav,"They live near the station, but they leave early.",leave,vowels,not clear,live,
//   mia-1.wav,"They live near the station, but they leave early.",live,vowels,clear,leave,
//   ken-1.wav,I said two tickets.,two,main,clear,,
//
// teacher: “clear” or “not clear”. other: the word it is told apart from. syllable: for stress, which one is strong (1 is the first).
// area: vowels, start, bv, ends, groups, main or stress.
// --keep saves the service's replies there. With --replies the same folder is read instead, so the rules can be tried again
// without sending anything. When an area passes, add its line to PROVEN_AREAS in functions/pronunciation/areas.js.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AREA_IDS, areaName, cleanPractice, plainWord } from '../functions/pronunciation/areas.js';
import { RATE, measureWords, quality, readWav, toRate, wavOf } from '../functions/pronunciation/measure.js';
import { judge } from '../functions/pronunciation/rules.js';

/** What an area needs before a suggestion about it may stop saying “Not sure”. */
export const NEEDS = { judgements: 100, notClear: 30, agrees: 0.9, wrong: 0.02 };

/** A table as rows by column name. Quotes may hold commas. */
export function readTable(text) {
  const rows = [[]]; let cell = '', quoted = false;
  const end = () => { rows.at(-1).push(cell.trim()); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true; else if (c === ',') end(); else if (c === '\n') { end(); rows.push([]); } else if (c !== '\r') cell += c;
  }
  end();
  const [head, ...body] = rows.filter(r => r.some(Boolean));
  return body.map(r => Object.fromEntries((head ?? []).map((h, i) => [h.toLowerCase().replace(/^\uFEFF/, ''), r[i] ?? ''])));
}
/** The rows of a table that can be used, or what is wrong with it. */
export function checkRows(rows) {
  return rows.map((r, i) => {
    const said = r.teacher?.toLowerCase(), where = `Row ${i + 2}: `;
    if (!r.recording || !r.sentence || !r.word) throw Error(where + 'it needs a recording, a sentence and a word.');
    if (basename(r.recording) !== r.recording) throw Error(where + 'the recording is a file name, with no folder.');
    if (!AREA_IDS.includes(r.area)) throw Error(where + `the area is one of ${AREA_IDS.join(', ')}.`);
    if (!['clear', 'not clear'].includes(said)) throw Error(where + 'the teacher’s answer is “clear” or “not clear”.');
    return { ...r, word: plainWord(r.word), clear: said === 'clear' };
  });
}
/** What the rules say about each row of one recording: 'clear', 'not clear' or 'not sure'. */
export function decide(rows, heard, samples, rate = RATE) {
  const practice = cleanPractice({
    text: rows[0].sentence, pairs: rows.filter(r => r.other).map(r => ({ a: r.word, b: r.other })), main: rows.find(r => r.area === 'main')?.word ?? '',
    stress: Object.fromEntries(rows.filter(r => r.area === 'stress' && r.syllable).map(r => [r.word, Number(r.syllable) - 1])),
  });
  const analysis = measureWords(heard, samples, rate), proven = Object.fromEntries(AREA_IDS.map(id => [id, {}])), by = {};
  return rows.map(r => {
    by[r.area] ??= judge(analysis, practice, { kind: 'areas', areas: [r.area], proven, all: true }).work;
    const found = by[r.area].find(w => w.area === r.area && (w.words.includes(r.word) || r.area === 'main'));
    return { ...r, tool: !found ? 'clear' : found.unsure ? 'not sure' : 'not clear' };
  });
}
/** For each area: how often they agree, what was missed and what was corrected although the teacher heard no problem. */
export function report(done) {
  return AREA_IDS.flatMap(area => {
    const all = done.filter(r => r.area === area);
    if (!all.length) return [];
    const said = all.filter(r => r.tool !== 'not sure'), clear = said.filter(r => r.clear), not = said.filter(r => !r.clear), share = (n, of) => (of ? n / of : 0);
    const agrees = share(said.filter(r => r.clear === (r.tool === 'clear')).length, said.length), missed = share(not.filter(r => r.tool === 'clear').length, not.length), wrong = share(clear.filter(r => r.tool === 'not clear').length, clear.length);
    return [{ area, judgements: all.length, notClear: all.filter(r => !r.clear).length, recordings: new Set(all.map(r => r.recording)).size, notSure: all.length - said.length, agrees, missed, wrong,
      passes: said.length >= NEEDS.judgements && not.length >= NEEDS.notClear && agrees >= NEEDS.agrees && wrong < NEEDS.wrong }];
  });
}
const pc = n => `${Math.round(n * 1000) / 10}%`;
export const words = (rows, on) => rows.map(r => `${areaName(r.area)}: ${r.judgements} judgements in ${r.recordings} recordings. Agrees ${pc(r.agrees)}, misses ${pc(r.missed)}, wrongly corrects ${pc(r.wrong)}, not sure ${r.notSure}.\n  `
  + (r.passes ? `It passes. Add to PROVEN_AREAS: ${r.area}: { on: '${on}', recordings: ${r.recordings}, agrees: ${r.agrees.toFixed(3)}, wrong: ${r.wrong.toFixed(3)} },` : `Not yet: it needs ${NEEDS.judgements} judgements it was sure about, ${NEEDS.notClear} of them not clear, ${pc(NEEDS.agrees)} agreement and fewer than ${pc(NEEDS.wrong)} wrong corrections.`)).join('\n');

async function main() {
  const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
  const folder = arg('recordings'), table = arg('judgements'), keep = arg('keep'), replies = arg('replies');
  if (!folder || !table) throw Error('Give --recordings (a folder of WAV files) and --judgements (the table). How is at the top of this file.');
  const rows = checkRows(readTable(readFileSync(table, 'utf8'))), done = [], left = [];
  let service = null;
  if (!replies) {
    const { azureService, KEY, REGION } = await import('../functions/pronunciation/service.js');
    if (!process.env[KEY] || !process.env[REGION]) throw Error(`Set ${KEY} and ${REGION}, or give --replies with replies kept before.`);
    service = azureService({ key: process.env[KEY], region: process.env[REGION] });
  }
  if (keep) mkdirSync(keep, { recursive: true });
  for (const name of new Set(rows.map(r => r.recording))) {
    const mine = rows.filter(r => r.recording === name);
    if (new Set(mine.map(r => r.sentence)).size > 1) throw Error(`${name} has more than one sentence in the table.`);
    try {
      const was = readWav(new Uint8Array(readFileSync(join(folder, name)))), samples = was.rate === RATE ? was.samples : toRate(was.samples, was.rate, RATE), q = quality(samples, RATE, mine[0].sentence.split(/\s+/).length);
      if (!q.ok) { left.push(`${name}: we couldn’t hear this well (${q.problem})`); continue; }
      const kept = replies && join(replies, name + '.json');
      if (kept && !existsSync(kept)) { left.push(`${name}: no reply was kept`); continue; }
      const heard = kept ? JSON.parse(readFileSync(kept, 'utf8')) : await service.assess({ audio: wavOf(samples, RATE), text: mine[0].sentence });
      if (keep) writeFileSync(join(keep, name + '.json'), JSON.stringify(heard));
      done.push(...decide(mine, heard, samples));
    } catch (e) { left.push(`${name}: ${e.message}`); }
  }
  console.log(words(report(done), new Date().toISOString().slice(0, 10)) || 'Nothing could be checked.');
  if (left.length) console.log(`\nLeft out, ${left.length}:\n${left.join('\n')}`);
  const apart = done.filter(r => r.tool !== 'not sure' && r.clear !== (r.tool === 'clear'));
  if (apart.length) console.log(`\nListen to these again:\n${apart.map(r => `${r.recording}, “${r.word}”, ${r.area}: the teacher heard ${r.clear ? 'clear' : 'not clear'}, the rules said ${r.tool}`).join('\n')}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e.message); process.exitCode = 1; });
