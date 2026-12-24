import { memo, useMemo, useRef, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../../components/TaskRenderer';
import { compareContent, compareText, withArrivals, type Runs } from './compare';
import { EMPTY_PART, NO_STEPS, NONE, type Step } from './AiLive';
import type { LivePage, LivePart } from './run';

// The sheet of paper in AiLive: the draft as far as it is written, and its changes as they are shown.

export default function LiveSheet({ page, to, steps, played, active, pen, arrive, classId }: { page: LivePage; to: LivePage | null; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; pen: boolean; arrive: boolean; classId?: string }) {
  const count = Math.max(page.parts.length, to?.parts.length ?? 0), many = count > 1;
  return <>
    {(page.title || to?.title) && <h3 className="ai-live-title"><Line text={page.title} to={to?.title} place="title" steps={steps} played={played} active={active} arrive={arrive} pen={pen && !page.parts.length} /></h3>}
    {Array.from({ length: count }, (_, i) => {
      const own = `${i}:`, mine = steps.some(s => s.place.startsWith(own));
      return <Part key={i} index={i} many={many} part={page.parts[i] ?? EMPTY_PART} to={to ? to.parts[i] ?? EMPTY_PART : null} steps={mine ? steps : NO_STEPS} played={mine ? played : NONE} active={active.startsWith(own) ? active : ''} pen={pen && i === page.parts.length - 1} arrive={arrive} classId={classId} />;
    })}
  </>;
}

type PartProps = { index: number; many: boolean; part: LivePart; to: LivePart | null; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; pen: boolean; arrive: boolean; classId?: string };
const Part = memo(function Part({ index, many, part, to, steps, played, active, pen, arrive, classId }: PartProps) {
  const runs = useRef<Runs>(new Map());
  const place = (name: string) => `${index}:${name}`;
  const compared = useMemo(() => to ? compareContent(part.content, to.content, ...playing(place('body'), steps, played, active)) : null, [part, to, steps, played, active]); // eslint-disable-line react-hooks/exhaustive-deps
  const written = useMemo(() => compared || !arrive ? part.content : withArrivals(part.content, runs.current, performance.now(), pen), [part.content, compared, arrive, pen]);
  const content = compared?.content ?? written;
  const numberAs = useMemo(() => compared && Object.keys(compared.numberAs).length ? compared.numberAs : undefined, [compared]);
  const line = (name: 'title' | 'instructions') => <Line text={part[name] ?? ''} to={to ? to[name] ?? '' : undefined} place={place(name)} steps={steps} played={played} active={active} arrive={arrive} pen={pen && !part.content?.content?.length && (name === 'instructions' || !part.instructions)} />;
  const has = !!content?.content?.length;
  const headed = many || !!part.title || !!to?.title || !!part.meta;
  return <section className="ai-live-part" data-part={index} data-many={many || undefined}>
    {headed && <header className="ai-live-parthead">
      {many && <span className="ai-live-n" aria-hidden="true">{index + 1}</span>}
      <h4 className="task-title">{line('title')}</h4>
      {(to?.meta ?? part.meta) && <span className="ai-live-meta">{to?.meta ?? part.meta}</span>}
    </header>}
    {(part.instructions || to?.instructions) && <p className="task-instr">{line('instructions')}</p>}
    {has && <div className="ai-live-body" {...{ inert: '' }}><TaskRenderer content={content} responses={{}} disabled teacher={!!part.key} revealed={part.key} reviewAllParts numberAs={numberAs} classId={classId} /></div>}
  </section>;
});

/** The steps of one place, as compare.ts knows them. */
function playing(place: string, steps: Step[], played: ReadonlySet<string> | 'all', active: string): [ReadonlySet<string>, string] {
  const mine = steps.filter(s => s.place === place);
  return [new Set(mine.filter(s => played === 'all' || played.has(s.id)).map(s => s.key)), mine.find(s => s.id === active)?.key ?? ''];
}
function Line({ text, to, place, steps, played, active, arrive, pen }: { text: string; to?: string; place: string; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; arrive: boolean; pen: boolean }) {
  const runs = useRef<Runs>(new Map());
  const nodes = to !== undefined && to !== text ? compareText(text, to, ...playing(place, steps, played, active)).content.content?.[0]?.content
    : arrive ? withArrivals({ type: 'doc', content: text ? [{ type: 'text', text }] : [] }, runs.current, performance.now(), pen)?.content : text ? [{ type: 'text', text }] : [];
  const draw = (n: JSONContent, i: number): ReactNode => {
    if (n.type === 'aiLive') return <span key={i} className={'ai-live-' + n.attrs?.k}>{n.content?.map(draw)}</span>;
    const a = n.marks?.find(m => m.type === 'aiLive')?.attrs;
    const Tag = a?.k === 'old' ? 'del' : a?.k === 'fresh' ? 'ins' : 'span';
    return <Tag key={i} className={a ? 'ai-live-' + a.k + (a.pen ? ' has-pen' : '') + (a.gap ? ' is-gap' : '') : undefined} data-step={a?.i} data-s={a?.s}>{n.text}</Tag>;
  };
  return <span data-place={place}>{nodes?.map(draw)}</span>;
}
