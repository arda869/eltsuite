import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { SaveState } from '../components/SaveState';
import { TOOL_COLOURS } from '../components/suiteIcons';
import { ChartEditor } from '../figures/ChartEditor';
import { FigureCanvas } from '../figures/FigureCanvas';
import MapEditor from '../figures/MapEditor';
import { blankChart, blankMap } from '../figures/figureTemplates';
import '../figures/figures.css';
import { useAppOn } from '../lib/admin';
import type { SharedDoc } from '../lib/sharedDocs';
import { useMedia } from '../lib/useMedia';
import { AddToLesson } from './AddToLesson';
import { TOOL, chartOf, mapOf, newTalk, newWrite, shownName, type ToolKind } from './model';
import { downloadFigure, printTool } from './output';
import { newSay } from '../pronunciation/model';
import { useToWait } from './news';
import { useTool } from './useTool';
import './tools.css';

const TalkFile = lazy(() => import('./TalkFile'));
const SayFile = lazy(() => import('./SayFile'));
const WriteFile = lazy(() => import('./WriteFile'));

// A map, a chart, a conversation or a writing task on a page of its own. It saves by itself. Its buttons are in the bar:
// Download, Print and, last, Add to a lesson.

export function ToolFile({ d, title, canEdit, mine, slot, onTitle, onRename }: { d: SharedDoc; title: string; canEdit: boolean; mine: boolean; slot: HTMLElement | null; onTitle: (t: string) => void; onRename?: (t: string) => Promise<unknown> }) {
  const kind = d.kind as ToolKind;
  const { tool, change, status, save } = useTool(d, () => (kind === 'map' ? { figure: blankMap() } : kind === 'chart' ? { figure: blankChart() } : kind === 'talk' ? { talk: newTalk() } : kind === 'say' ? { say: newSay() } : { write: newWrite() }));
  const [adding, setAdding] = useState(false);
  const small = useMedia('(max-width: 720px)');
  const withClasses = useAppOn()('classes');
  const waits = useToWait(d);
  const figure = tool.figure, map = mapOf(tool), chart = chartOf(tool);
  const shown = shownName(title, kind, tool);
  const bar = <>
    {waits && <Link className="btn" to={waits.to}>{waits.words}</Link>}
    {figure && kind !== 'write' && <button type="button" className="btn ghost xt-wide" onClick={() => void downloadFigure(figure, shown)}>Download</button>}
    <button type="button" className="btn ghost xt-wide" onClick={() => void printTool(d.id, kind, shown, tool, TOOL_COLOURS[TOOL[kind].app])}>Print</button>
    {mine && withClasses && <button type="button" className="btn primary" onClick={() => { void save(); setAdding(true); }}>Add to a lesson</button>}
  </>;
  return (
    <div className="xt-file">
      {slot && createPortal(bar, slot)}
      {canEdit && <SaveState className="xt-unsaved" status={status}>We couldn’t save that just now. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>}
      {map || chart ? (
        canEdit && !small ? (map ? <MapEditor key={d.id} page figure={map} onSave={(f) => change({ ...tool, figure: f })} /> : <ChartEditor page figure={chart!} onSave={(f) => change({ ...tool, figure: f })} />)
          : <div className="xt-figure"><FigureCanvas figure={(map ?? chart)!} />{canEdit && <p>Open this on a bigger screen to change it.</p>}</div>
      ) : (
        <Suspense fallback={<p className="xt-wait" role="status">One moment…</p>}>
          {kind === 'talk' ? <TalkFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />
            : kind === 'say' ? <SayFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />
            : <WriteFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />}
        </Suspense>
      )}
      {adding && <AddToLesson d={{ ...d, title }} tool={tool} onClose={() => setAdding(false)} />}
    </div>
  );
}
