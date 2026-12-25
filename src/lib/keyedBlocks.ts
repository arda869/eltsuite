// Where the answers go in the printed blocks, for slides that show them (src/slides). Paper keeps its answers
// in the key at the end; a slide shows the same question again with its answers written in, so each block has to
// know its own. Only used when a task is flattened with `keyed`.
import type { Block, Run } from './worksheet';
import { highlightGroups, type PackKind } from './pack';

const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
type Data = Record<string, any>;
const tidy = (words: string[]) => words.join(' ').replace(/\s+([.,!?;:])/g, '$1');

/** The blocks one question element printed as, with its answers put into them. */
export function keyPack(kind: PackKind, made: Block[], pub: Data, key: Data): void {
  const paras = made.filter((b): b is Extract<Block, { kind: 'p' }> => b.kind === 'p');
  const lines = made.find((b): b is Extract<Block, { kind: 'lines' }> => b.kind === 'lines');
  const box = made.find((b): b is Extract<Block, { kind: 'box' }> => b.kind === 'box');
  const table = made.find((b): b is Extract<Block, { kind: 'table' }> => b.kind === 'table');
  const blanks = paras.flatMap((p) => p.runs).filter((r) => r.blank);
  switch (kind) {
    case 'fix': {
      const toks: string[] = pub.toks ?? [], range: number[] = key.range ?? [], fixed = String(key.fixes?.[0] ?? '');
      if (!lines || !range.length || !fixed) return;
      // A full stop on the mistake stays on its correction.
      const stop = /[.,!?;:]$/.test(fixed) ? '' : /[.,!?;:]+$/.exec(toks[range[range.length - 1]] ?? '')?.[0] ?? '';
      lines.ans = tidy(toks.flatMap((w, i) => (i === range[0] ? [fixed + stop] : range.includes(i) ? [] : [w])));
      return;
    }
    case 'categorise': {
      if (!table) return;
      const cats = (pub.cats as string[]).map((_, c) => (pub.items as string[]).filter((_, i) => key.map?.[i] === c));
      const rows = Math.max(table.rows.length - 1, ...cats.map((c) => c.length));
      while (table.rows.length - 1 < rows) table.rows.push(cats.map(() => ''));
      table.fill = [cats.map(() => ''), ...Array.from({ length: rows }, (_, r) => cats.map((c) => c[r] ?? ''))];
      return;
    }
    case 'transform':
      if (blanks[0]) blanks[0].ans = String(key.answers?.[0] ?? '');
      return;
    case 'highlight': {
      const hits = new Set(highlightGroups(key.groups).flat());
      const toks = pub.toks as string[];
      const words = (from: number, to: number): Run[] => {
        const out: Run[] = [];
        for (let i = from; i < to; i++) {
          const hit = hits.has(i), last = out[out.length - 1], gap = i > from && !/^[.,!?;:]/.test(toks[i]) ? ' ' : '';
          if (last && !!last.hit === hit) last.t += gap + toks[i];
          else { if (last && gap) { if (last.hit) out.push({ t: gap }); else last.t += gap; } out.push({ t: toks[i], ...(hit ? { hit } : {}) }); }
        }
        return out;
      };
      // The words are the last run of their line: the only one in a text, one for each turn in a dialogue.
      if (Array.isArray(pub.turns) && pub.format === 'dialogue') pub.turns.forEach((turn: { start: number; end: number }, i: number) => { const p = paras[i + 1]; if (p) p.runs = [...p.runs.slice(0, -1), ...words(turn.start, turn.end)]; });
      else if (paras[0]) paras[0].runs = [...paras[0].runs.slice(0, -1), ...words(0, toks.length)];
      return;
    }
    case 'sentences':
      if (lines) lines.ans = ((key.order ?? []) as number[]).map((i) => UP[i]).join('   ');
      return;
    case 'label':
      blanks.forEach((r, i) => { r.ans = String(pub.labels?.[key.map?.[i]] ?? ''); });
      return;
    case 'odd':
      if (box && Number(key.odd) >= 0) box.right = Number(key.odd);
      return;
    case 'gapped': {
      const p = paras[0], at = p?.runs.findIndex((r) => r.t?.includes(' [ '));
      if (!p || at === undefined || at < 0) return;
      const parts = String(p.runs[at].t).split(/ \[ (\d+) \] /);
      p.runs.splice(at, 1, ...parts.flatMap((part, i): Run[] => (i % 2 ? [{ t: ' ' }, { num: Number(part) }, { blank: 6, ans: UP[key.map?.[Number(part) - 1]] ?? '', drop: true }, { t: ' ' }] : part ? [{ t: part }] : [])));
      return;
    }
    case 'matching':
      blanks.forEach((r, i) => { r.ans = String(pub.options?.[key.map?.[i]] ?? ''); });
      return;
    case 'dictation':
      if (lines) lines.ans = String(key.sentence ?? '');
      return;
    case 'pairs':
      paras.slice(1).forEach((p, i) => {
        const item = pub.items?.[i];
        if (item) p.runs = [...p.runs.slice(0, -1), { options: item.options, right: [Number(key.map?.[i])] }];
      });
      return;
    case 'crossword': {
      if (!table) return;
      const fill = table.rows.map((r) => r.map(() => ''));
      (pub.clues ?? []).forEach((c: { dir: string; row: number; col: number }, i: number) => {
        [...String(key.words?.[i] ?? key.layout?.[i]?.word ?? '')].forEach((ch, k) => { const row = fill[(c.dir === 'across' ? c.row : c.row + k) + 1]; if (row) row[c.dir === 'across' ? c.col + k : c.col] = ch.toUpperCase(); });
      });
      table.fill = fill;
      return;
    }
    case 'wordsearch': {
      if (!table) return;
      const fill = table.rows.map((r) => r.map(() => ''));
      (key.placed ?? []).forEach((w: { row: number; col: number; dir: string; word: string }) => {
        const [dr, dc] = String(w.dir).split(',').map(Number);
        [...String(w.word)].forEach((_, k) => { const row = fill[w.row + dr * k + 1]; if (row) row[w.col + dc * k] = table.rows[w.row + dr * k + 1]?.[w.col + dc * k] ?? ''; });
      });
      table.fill = fill;
      return;
    }
    case 'snake': {
      const snake = made.find((b): b is Extract<Block, { kind: 'snake' }> => b.kind === 'snake');
      if (snake) snake.rings = (key.placed ?? []).map((p: { start: number; word: string }) => ({ start: p.start, len: String(p.word).length }));
      return;
    }
    default:
  }
}
