import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTeacherClasses } from '../../lib/coteach';
import { useAuth } from '../../lib/auth';
import { NSelect } from '../../components/Select';
import type { Stamp } from '../edit/types';
import type { PageSize } from '../pdfData';
import { toStack, useSpread } from '../PdfStack';
import { parsePages } from '../pageTools';
import { hasHeader, headerStamps, type Header } from './header';
import { Panel, Switch, apart, useStack } from './ui';

export function StampSvg({ size, stamps }: { size: PageSize; stamps: Stamp[] }) {
  return (
    <svg className="pdf-stamps" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
      {stamps.map((s, i) => ('t' in s ? <text key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.bold ? 700 : 400} fill={s.c} textAnchor={s.al === 'right' ? 'end' : s.al === 'center' ? 'middle' : 'start'}>{s.t}</text> : <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.c} />))}
    </svg>
  );
}
export function HeaderLayer({ header, pages }: { header?: Header; pages: PageSize[] }) {
  const stack = useStack(pages.length);
  useSpread();
  if (!stack || !hasHeader(header)) return null;
  const all = headerStamps(header, pages);
  return createPortal(<span className="hdr-layer" {...apart}>{pages.map((p, i) => { const list = all.filter((s) => s.page === i), at = toStack(pages, i, 0, 0); return list.length ? <span key={i} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }}><StampSvg size={p} stamps={list} /></span> : null; })}</span>, stack);
}
// Pages whose own words are where the header or footer goes.
export const crowded = (h: Header | undefined, tops: Record<number, { top: number; foot: number }>, pages: PageSize[]) => pages.flatMap((p, i) => { const t = tops[i]; if (!t || !h || (h.pages && !h.pages.includes(i))) return []; return ((h.name || h.cls?.trim()) && t.top * p.h < 32) || ((h.unit?.trim() || h.number) && t.foot * p.h > p.h - 30) ? [i] : []; });

export function HeaderPanel({ header = {}, set, pages, tops, onClose }: { header?: Header; set: (h: Header | undefined) => void; pages: PageSize[]; tops: Record<number, { top: number; foot: number }>; onClose: () => void }) {
  const { user } = useAuth(), { classes } = useTeacherClasses(user?.uid);
  const [which, setWhich] = useState(header.pages ? header.pages.map((p) => p + 1).join(', ') : ''), [some, setSome] = useState(!!header.pages);
  const [cls, setCls] = useState(header.cls ?? ''), [unit, setUnit] = useState(header.unit ?? '');
  useEffect(() => { setCls(header.cls ?? ''); setUnit(header.unit ?? ''); }, [header.cls, header.unit]);
  const put = (more: Partial<Header>) => { const h = { ...header, ...more }; set(hasHeader(h) ? h : undefined); };
  const near = crowded(header, tops, pages);
  return (
    <Panel icon="header" title="Header and footer" onClose={onClose} foot={hasHeader(header) && <button type="button" className="btn small-btn" onClick={() => set(undefined)}>Remove the header and footer</button>}>
      <p className="pds-lead">What you choose shows on the pages as you choose it. The PDF underneath isn’t changed.</p>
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
      {near.length > 0 && <p className="pte-warn" role="status">There’s little room on {near.length === pages.length && near.length > 1 ? 'these pages' : `page ${near.map((n) => n + 1).join(', ')}`}. Their own words are close to the edge, so look before you print.</p>}
    </Panel>
  );
}
