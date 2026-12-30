import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Enlarge } from '../components/Enlarge';
import { MoreButton } from '../components/MoreButton';
import { SaveState } from '../components/SaveState';
import { TOOL_COLOURS } from '../components/suiteIcons';
import { ChartEditor } from '../figures/ChartEditor';
import { FigureCanvas } from '../figures/FigureCanvas';
import MapEditor from '../figures/MapEditor';
import { blankChart, blankMap } from '../figures/figureTemplates';
import '../figures/figures.css';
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
// Download and Print. Comments, Share and Add to a lesson come after them, as in every file (DocPage).

export function ToolFile({ d, title, canEdit, mine, slot, adding, onAdded, onTitle, onRename }: { d: SharedDoc; title: string; canEdit: boolean; mine: boolean; slot: HTMLElement | null; /** Add to a lesson was chosen in the bar. */ adding: boolean; onAdded: () => void; onTitle: (t: string) => void; onRename?: (t: string) => Promise<unknown> }) {
  const kind = d.kind as ToolKind;
  const { tool, change, status, save } = useTool(d, () => (kind === 'map' ? { figure: blankMap() } : kind === 'chart' ? { figure: blankChart() } : kind === 'talk' ? { talk: newTalk() } : kind === 'say' ? { say: newSay() } : { write: newWrite() }));
  useEffect(() => { if (adding) void save(); }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drawing, setDrawing] = useState(false); // on a phone: its editor, in a window over the picture
  const small = useMedia('(max-width: 720px)'), navigate = useNavigate();
  const waits = useToWait(d);
  const figure = tool.figure, map = mapOf(tool), chart = chartOf(tool);
  const shown = shownName(title, kind, tool);
  const bar = <>
    {waits && !small && <Link className="btn" to={waits.to}>{waits.n} to check</Link>}
    {figure && kind !== 'write' && <button type="button" className="btn ghost xt-wide" onClick={() => void downloadFigure(figure, shown)}>Download</button>}
    <button type="button" className="btn ghost xt-wide" onClick={() => void printTool(d.id, kind, shown, tool, TOOL_COLOURS[TOOL[kind].app])}>Print</button>
    {small && <MoreButton label="More" items={() => [
      ...(waits ? [{ label: `${waits.n} to check`, icon: 'check', onClick: () => navigate(waits.to) }, 'sep' as const] : []),
      ...(figure && kind !== 'write' ? [{ label: 'Download', icon: 'import', onClick: () => void downloadFigure(figure, shown) }] : []),
      { label: 'Print', icon: 'print', onClick: () => void printTool(d.id, kind, shown, tool, TOOL_COLOURS[TOOL[kind].app]) },
      ...(mine ? ['sep' as const, { label: 'Messages', icon: 'message', onClick: () => navigate('/people') }] : []),
    ]} />}
  </>;
  return (
    <div className="xt-file">
      {slot && createPortal(bar, slot)}
      {canEdit && <SaveState className="xt-unsaved" status={status}>We couldn’t save your changes. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>}
      {map || chart ? (
        canEdit && !small ? (map ? <MapEditor key={d.id} page figure={map} onSave={(f) => change({ ...tool, figure: f })} /> : <ChartEditor page figure={chart!} onSave={(f) => change({ ...tool, figure: f })} />)
          : <div className="xt-figure"><Enlarge name={shown} view={<FigureCanvas figure={(map ?? chart)!} />}><FigureCanvas figure={(map ?? chart)!} /></Enlarge>{canEdit && <button type="button" className="btn primary" onClick={() => setDrawing(true)}>Edit the {map ? 'map' : 'chart'}</button>}
              {drawing && map && <MapEditor figure={map} onSave={(f) => change({ ...tool, figure: f })} onClose={() => setDrawing(false)} />}
              {drawing && chart && <ChartEditor figure={chart} onSave={(f) => change({ ...tool, figure: f })} onClose={() => setDrawing(false)} />}</div>
      ) : (
        <Suspense fallback={<p className="xt-wait" role="status">One moment…</p>}>
          {kind === 'talk' ? <TalkFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />
            : kind === 'say' ? <SayFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />
            : <WriteFile d={d} title={title} tool={tool} canEdit={canEdit} mine={mine} onChange={change} onTitle={onTitle} onRename={onRename} />}
        </Suspense>
      )}
      {adding && <AddToLesson d={{ ...d, title }} tool={tool} onClose={onAdded} />}
    </div>
  );
}
