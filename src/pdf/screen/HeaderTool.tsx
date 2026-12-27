import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTeacherClasses } from '../../lib/coteach';
import { useAuth } from '../../lib/auth';
import { NSelect } from '../../components/Select';
import type { Stamp } from '../edit/types';
import type { PageSize } from '../pdfData';
import { toStack, useSpread } from '../PdfStack';
import { parsePages } from '../pageTools';
import { hasHeader, headerStamps, noRoom, type Edges, type Header, type Part } from './header';
import { Panel, Switch, apart, useStack } from './ui';

export function StampSvg({ size, stamps }: { size: PageSize; stamps: Stamp[] }) {
  return (
    <svg className="pdf-stamps" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
      {stamps.map((s, i) => ('t' in s ? <text key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.bold ? 700 : 400} fill={s.c} textAnchor={s.al === 'right' ? 'end' : s.al === 'center' ? 'middle' : 'start'}>{s.t}</text> : <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.c} />))}
    </svg>
  );
}
export function HeaderLayer({ header, pages, edges }: { header?: Header; pages: PageSize[]; edges: Edges | null }) {
  const stack = useStack(pages.length);
  useSpread();
  if (!stack || !hasHeader(header) || !edges) return null;
  const all = headerStamps(header, pages, undefined, edges);
  return createPortal(<span className="hdr-layer" {...apart}>{pages.map((p, i) => { const list = all.filter((s) => s.page === i), at = toStack(pages, i, 0, 0); return list.length ? <span key={i} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }}><StampSvg size={p} stamps={list} /></span> : null; })}</span>, stack);
}
const PART: Record<Part, string> = { name: 'the line for the name', cls: 'the class', unit: 'the unit', number: 'the page number' };
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
// “Page 1 already has words where the unit goes, so ours is left off there.”
export function whyNot(gone: Partial<Record<Part, number[]>>, count: number): string[] {
  const by = new Map<string, Part[]>();
  (Object.entries(gone) as [Part, number[]][]).forEach(([p, l]) => by.set(l.join(), [...(by.get(l.join()) ?? []), p]));
  return [...by].map(([k, ps]) => { const l = k.split(',').map((n) => +n + 1), all = l.length === count && count > 1; return `${all ? 'Every page' : l.length === 1 ? `Page ${l[0]}` : `Pages ${list(l.map(String))}`} already ${all || l.length === 1 ? 'has' : 'have'} words where ${list(ps.map((p) => PART[p]))} ${ps.length > 1 ? 'go, so ours are' : 'goes, so ours is'} left off ${l.length === 1 || all ? 'there' : 'those pages'}.`; });
}

export function HeaderPanel({ header = {}, set, pages, edges, onClose }: { header?: Header; set: (h: Header | undefined) => void; pages: PageSize[]; edges: Edges | null; onClose: () => void }) {
  const { user } = useAuth(), { classes } = useTeacherClasses(user?.uid);
  const [which, setWhich] = useState(header.pages ? header.pages.map((p) => p + 1).join(', ') : ''), [some, setSome] = useState(!!header.pages);
  const [cls, setCls] = useState(header.cls ?? ''), [unit, setUnit] = useState(header.unit ?? '');
  useEffect(() => { setCls(header.cls ?? ''); setUnit(header.unit ?? ''); }, [header.cls, header.unit]);
  const put = (more: Partial<Header>) => { const h = { ...header, ...more }; set(hasHeader(h) ? h : undefined); };
  const gone = whyNot(noRoom(header, pages, edges), pages.length);
  return (
    <Panel icon="header" title="Header and footer" onClose={onClose} foot={hasHeader(header) && <button type="button" className="btn small-btn" onClick={() => set(undefined)}>Remove the header and footer</button>}>
      <p className="pds-lead">The pages show your choices straight away. The PDF underneath doesn’t change.</p>
      <h3>At the top</h3>
      <Switch label="A line for the name" on={!!header.name} set={(name) => put({ name })} />
      <label className="pds-f"><span>Class</span><input value={cls} maxLength={60} placeholder="B1 Evening" onChange={(e) => setCls(e.target.value)} onBlur={() => cls !== (header.cls ?? '') && put({ cls })} onKeyDown={(e) => e.key === 'Enter' && put({ cls })} /></label>
      {!!classes?.length && <NSelect aria-label="Use the name of one of your classes" value="" onChange={(e) => { const c = classes.find((x) => x.id === e.target.value); if (c) put({ cls: c.name }); }}><option value="">Use one of your classes…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NSelect>}
      <h3>At the foot</h3>
      <label className="pds-f"><span>Unit</span><input value={unit} maxLength={80} placeholder="Unit 6 · Things we keep" onChange={(e) => setUnit(e.target.value)} onBlur={() => unit !== (header.unit ?? '') && put({ unit })} onKeyDown={(e) => e.key === 'Enter' && put({ unit })} /></label>
      <Switch label="Page number" on={!!header.number} set={(number) => put({ number })} />
      <h3>Which pages</h3>
      <Switch label="All pages" on={!some} set={(v) => { setSome(!v); if (v) { setWhich(''); put({ pages: null }); } }} />
      {some && <label className="pds-f"><span>Pages, for example 1-3, 5</span><input value={which} inputMode="numeric" onChange={(e) => { setWhich(e.target.value); const l = parsePages(e.target.value, pages.length); if (l.length) put({ pages: l }); }} /></label>}
      {gone.length > 0 && !header.over && gone.map((t) => <p key={t} className="pte-warn" role="status">{t}</p>)}
      {(gone.length > 0 || header.over) && <Switch label="Put ours there too" hint="The header or footer may print over the page’s own words" on={!!header.over} set={(over) => put({ over })} />}
    </Panel>
  );
}
