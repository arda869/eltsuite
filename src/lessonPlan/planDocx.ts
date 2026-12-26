// The lesson plan as a Word file: the same parts, words and order as the printed plan (planHtml.ts), with our fonts
// inside the file. The procedure is a landscape page, and a stage's name and aim span all its tasks.
import { officeWords } from '../lib/officeWords';
import { AlignmentType, BorderStyle, Document, Footer, Packer, PageNumber, PageOrientation, Paragraph, SectionType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, VerticalMergeType, WidthType } from 'docx';
import { noteParts } from '../lib/teacherNotes';
import { aimOf, hasWords, itemWritten, PATTERNS, rowMinutes, rowName, runningClock, SIDES, totalMinutes, wayOf, type PlanRow } from '../lib/lessonPlan';
import { AIM_LEAD, factLine, lined, noteOf, planSections, type PlanLook } from './planHtml';
import type { PlanPage } from './usePlanPage';

const PORTRAIT = 11906 - 2 * 1000, LANDSCAPE = 16838 - 2 * 850;

export async function planDocx(p: PlanPage, o: Pick<PlanLook, 'accent' | 'mono' | 'size' | 'clear' | 'comments'>): Promise<Blob> {
  const K = { standard: 1, large: 1.2, xl: 1.4 }[o.size], S = (n: number) => Math.round(n * K);
  const SERIF = o.clear ? 'Verdana' : 'Fraunces', SANS = o.clear ? 'Verdana' : 'Karla';
  const ink = '262420', muted = '66615B', dark = (hex: string) => [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('').toUpperCase();
  const ACC = o.mono || !/^#[\da-f]{6}$/i.test(o.accent) ? '1D1B18' : dark(o.accent);
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'D6D3CD' }, strong = { ...line, color: 'A9A49D' }, none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const all = { top: line, bottom: line, left: line, right: line };
  const font = async (f: string) => new Uint8Array(await (await fetch(`/fonts/${f}`)).arrayBuffer()) as unknown as Buffer;
  const fonts = o.clear ? [] : await Promise.all([font('Fraunces-Regular.ttf'), font('Karla-Regular.ttf')]).then(([fr, ka]) => [{ name: 'Fraunces', data: fr }, { name: 'Karla', data: ka }], () => []);

  const t = (text: string, x: { size?: number; bold?: boolean; italics?: boolean; color?: string; sans?: boolean } = {}) => new TextRun({ text, font: x.sans ? SANS : SERIF, size: S(x.size ?? 20), bold: x.bold, italics: x.italics, color: x.color ?? ink });
  const para = (children: TextRun[], after = 50) => new Paragraph({ spacing: { after, line: 276 }, children });
  const paras = (s: string | string[], x: Parameters<typeof t>[1] = {}) => { const list = typeof s === 'string' ? lined(s) : s; return list.length ? list.map((l) => para([t(l, x)])) : [para([])]; };
  const label = (s: string, size = 17) => para([t(s, { sans: true, bold: true, size, color: ACC })]);
  const head = (s: string) => new Paragraph({ keepNext: true, spacing: { before: 300, after: 120 }, border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: ACC, space: 3 } }, children: [new TextRun({ text: s, allCaps: true, bold: true, font: SANS, size: S(21), color: ACC, characterSpacing: 12 })] });
  const cell = (children: Paragraph[], width: number, x: { merge?: 'restart' | 'continue'; borders?: ConstructorParameters<typeof TableCell>[0]['borders'] } = {}) => new TableCell({
    children, width: { size: width, type: WidthType.DXA }, margins: { top: 80, bottom: 70, left: 120, right: 120 }, verticalAlign: VerticalAlign.TOP, borders: x.borders ?? all,
    ...(x.merge ? { verticalMerge: x.merge === 'restart' ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE } : {}),
  });
  const table = (widths: number[], rows: TableRow[]) => new Table({ layout: TableLayoutType.FIXED, columnWidths: widths, width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, rows });
  const heads = (names: string[], widths: number[]) => new TableRow({ tableHeader: true, cantSplit: true, children: names.map((n, i) => cell([para([t(n, { sans: true, bold: true, size: 15, color: muted })], 0)], widths[i], { borders: { top: none, left: none, right: none, bottom: strong } })) });
  const share = (of: number, ...parts: number[]) => { const sum = parts.reduce((a, b) => a + b, 0); return parts.map((x) => Math.floor((of * x) / sum)); };

  // The notes, line by line, with their bold, italic, underline and strike.
  const runsOf = (html: string, base: Parameters<typeof t>[1] = {}) => {
    const out: TextRun[] = [];
    const walk = (n: Node, m: { bold?: boolean; italics?: boolean; underline?: object; strike?: boolean }) => {
      if (n.nodeType === 3) { if (n.textContent) out.push(new TextRun({ text: n.textContent, font: SERIF, size: S(base.size ?? 19), color: base.color ?? ink, ...m })); return; }
      const tag = (n as Element).tagName;
      if (tag === 'BR') { out.push(new TextRun({ text: '', break: 1 })); return; }
      const next = { ...m, ...(tag === 'B' ? { bold: true } : tag === 'I' ? { italics: true } : tag === 'U' ? { underline: {} } : tag === 'S' ? { strike: true } : {}) };
      n.childNodes.forEach((c) => walk(c, next));
    };
    new DOMParser().parseFromString(html, 'text/html').body.childNodes.forEach((n) => walk(n, {}));
    return out;
  };
  const notes = (r: PlanRow): Paragraph[] => {
    const n = noteOf(p, r);
    if (!n) return r.instruction ? [para([t(r.instruction, { size: 19, color: muted })])] : [];
    return noteParts(n).flatMap((part) => [
      ...(part.label ? [label(part.label, 16)] : []),
      ...part.lines.map((l) => {
        if (l.kind !== 'li') return para(runsOf(l.html));
        const left = 300 + l.deep * 280;
        return new Paragraph({ spacing: { after: 40, line: 276 }, indent: { left, hanging: 300 }, tabStops: [{ type: 'left', position: left }], children: [t(`${l.n === null ? '•' : `${l.n}.`}\t`, { sans: true, bold: true, size: 16, color: ACC }), ...runsOf(l.html)] });
      }),
    ]);
  };

  const { plan, stages } = p, first: (Paragraph | Table)[] = [];
  first.push(new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: 'Lesson plan', allCaps: true, bold: true, font: SANS, size: S(15), color: ACC, characterSpacing: 24 })] }));
  first.push(new Paragraph({ spacing: { after: 200 }, children: [t(p.title, { sans: true, bold: true, size: 34, color: '4B4843' })] }));
  const facts = factLine(p), four = share(PORTRAIT, 1, 1, 1, 1), rows: TableRow[] = [];
  for (let i = 0; i < facts.length; i += 4) rows.push(new TableRow({ children: [0, 1, 2, 3].map((j) => { const f = facts[i + j]; return cell(f ? [para([t(f[0], { sans: true, bold: true, size: 14, color: muted })], 0), para([t(f[1])], 0)] : [para([])], four[j]); }) }));
  if (rows.length) first.push(table(four, rows), para([], 60));
  const two = share(PORTRAIT, 19, 81), rule = { top: none, left: none, right: none, bottom: line };
  const about: [string, Paragraph[]][] = [
    ...(plan.aim.trim() ? [['Main aim', [para([t(AIM_LEAD, { italics: true, color: muted })]), ...paras(plan.aim, { size: 22 })]] as [string, Paragraph[]]] : []),
    ...planSections(p).map(([name, list]) => [name, paras(list)] as [string, Paragraph[]]),
  ];
  if (about.length) first.push(table(two, about.map(([name, body]) => new TableRow({ children: [cell([label(name)], two[0], { borders: rule }), cell(body, two[1], { borders: rule })] }))));
  const bad = plan.problems.filter(hasWords), half = share(PORTRAIT, 1, 1);
  if (bad.length) first.push(head('Anticipated problems'), table(half, [heads(['Problem', 'Solution'], half), ...bad.map((x) => new TableRow({ cantSplit: true, children: [cell(paras(x.p), half[0]), cell(paras(x.s), half[1])] }))]));
  const items = plan.language.filter(itemWritten), sides = share(PORTRAIT, 15, 38, 24, 24);
  if (items.length) first.push(head('Language analysis'));
  for (const x of items) {
    first.push(new Paragraph({ keepNext: true, spacing: { before: 140, after: 40 }, children: [t(x.target || 'Language', { sans: true, bold: true, size: 22 })] }));
    if (x.sentence.trim()) first.push(new Paragraph({ keepNext: true, spacing: { after: 120 }, children: [t('Model sentence  ', { sans: true, bold: true, size: 15, color: muted }), t(x.sentence, { italics: true, size: 21 })] }));
    const shown = SIDES.filter(({ k }) => hasWords([x[k], x.problems[k]]) || (k === 'meaning' && hasWords(x.ccqs)));
    if (shown.length) first.push(table(sides, [heads(['', 'Analysis', 'Problem', 'Solution'], sides), ...shown.map(({ k, label: name }) => new TableRow({ cantSplit: true, children: [
      cell([label(name, 16)], sides[0]),
      cell([...(x[k].trim() || k !== 'meaning' ? paras(x[k], { size: 19 }) : []), ...(k === 'meaning' && x.ccqs.trim() ? [para([t('Concept-checking questions', { sans: true, bold: true, size: 15, color: muted })], 20), ...paras(x.ccqs, { size: 19 })] : [])], sides[1]),
      cell(paras(x.problems[k]?.p ?? '', { size: 19 }), sides[2]), cell(paras(x.problems[k]?.s ?? '', { size: 19 }), sides[3]),
    ] }))]));
  }

  const clock = runningClock(plan, stages, p.facts.start), cols = share(LANDSCAPE, ...(o.comments ? [9, 15, 20, 44, 12, 24] : [9, 16, 23, 58, 12]));
  const steps = stages.flatMap((s) => s.rows.map((r, i) => {
    const merge = s.rows.length > 1 ? (i ? 'continue' as const : 'restart' as const) : undefined, name = rowName(s, r), mins = rowMinutes(plan, r), body = [...(name ? [para([t(`${r.no}  `, { sans: true, bold: true, size: 17, color: ACC }), t(name, { sans: true, bold: true, size: 17 })])] : []), ...notes(r)];
    return new TableRow({ cantSplit: true, children: [
      cell([...(clock[r.id] ? [para([t(clock[r.id], { sans: true, bold: true, size: 17 })], 0)] : []), para(mins ? [t(`${mins} min`, { sans: true, size: 17 })] : [], 0)], cols[0]),
      cell(i ? [para([])] : [label(s.name)], cols[1], { merge }), cell(i ? [para([])] : paras(aimOf(plan, s), { size: 19 }), cols[2], { merge }),
      cell(body.length ? body : [para([])], cols[3]), cell([para([t(wayOf(plan, r).join(', '), { sans: true, bold: true, size: 17 })], 0)], cols[4]),
      ...(o.comments ? [cell([para([])], cols[5])] : []),
    ] });
  }));
  const total = totalMinutes(plan, stages), used = PATTERNS.filter((x) => stages.some((s) => s.rows.some((r) => wayOf(plan, r).includes(x.v))));
  const footer = () => new Footer({ children: [new Paragraph({ tabStops: [{ type: 'right', position: PORTRAIT }], children: [t([p.facts.klass, p.title, 'Lesson plan'].filter(Boolean).join(' · ') + '    ', { sans: true, size: 14, color: muted }), ...[PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES].map((x) => new TextRun({ children: [x], font: SANS, size: S(14), bold: true, color: ACC }))] })] });
  return officeWords(await Packer.toBlob(new Document({
    title: `${p.title} · Lesson plan`, creator: p.facts.teacher || 'ELT Suite', fonts,
    styles: { default: { document: { run: { font: SERIF, size: S(20), color: ink } } } },
    sections: [
      { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 900, left: 1000, right: 1000 } } }, footers: { default: footer() }, children: first },
      ...(steps.length ? [{
        properties: { type: SectionType.NEXT_PAGE, page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 850, bottom: 800, left: 850, right: 850 } } },
        footers: { default: footer() },
        children: [
          head('Procedure'), table(cols, [heads(['Time', 'Stage', 'Stage aim', 'Procedure', 'Interaction', ...(o.comments ? ['Tutor’s comments'] : [])], cols), ...steps]),
          new Paragraph({ spacing: { before: 140 }, alignment: AlignmentType.LEFT, children: [...(total ? [t(`Total: ${total} minutes     `, { sans: true, bold: true, size: 16 })] : []), t(used.map((x) => `${x.v} ${x.what.toLowerCase()}`).join('   '), { sans: true, size: 15, color: muted })] }),
        ],
      }] : []),
    ],
  })));
}
