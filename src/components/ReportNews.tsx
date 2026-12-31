import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useOpenReports } from '../pages/admin/openReports';
import { Loader } from './Loader';
import { Window } from './Window';
import { newsRead, useReportNews, type News } from '../lib/safety';
import { coverLine } from '../lib/cover';
import { UiIcon } from './UiIcon';
import './report.css';

const ReportList = lazy(() => import('../pages/admin/ReportList').then((m) => ({ default: m.ReportList })));

export function newsLine(n: News) {
  if (n.kind === 'cover') return coverLine(n);
  if (n.kind === 'class') return `Someone in ${n.className || 'your class'} sent a report. ${n.school || 'The ELT Suite team'} is reading it.`;
  const thing = n.what === 'post' || n.what === 'board' ? 'post' : 'message';
  if (n.result === 'down') return `We read your report. We took the ${thing} down.`;
  if (n.result === 'stopped' || n.what === 'person' || n.what === 'call') return n.result === 'none' ? 'We read your report. Thank you for telling us.' : 'We read your report and did something about it.';
  return `We read your report. We didn’t take the ${thing} down.`;
}
/** At the top of the chats: how this person's reports ended, and reports from a teacher's classes. Closing one removes it. */
export function ReportNews({ me }: { me: string }) {
  const { user, profile } = useAuth(), teacher = profile?.role === 'teacher' ? user!.uid : null;
  const list = useReportNews(me), waiting = useOpenReports(undefined, teacher), [params, setParams] = useSearchParams(), open = !!teacher && params.has('reports');
  const show = (on: boolean) => setParams((p) => { const n = new URLSearchParams(p); if (on) n.set('reports', ''); else n.delete('reports'); return n; }, { replace: !on });
  if (!list.length && !waiting && !open) return null;
  return (
    <div className="rn">
      {open && <Window size="lg" title="Reports from your classes" initial="window" onClose={() => show(false)}><Suspense fallback={<Loader />}><ReportList teacher={teacher} /></Suspense></Window>}
      {waiting > 0 && (
        <div className="rn-one" role="status">
          <p>{waiting === 1 ? 'There is a report about a learner in your class.' : `There are ${waiting} reports about learners in your classes.`}</p>
          <button type="button" className="btn small-btn" onClick={() => show(true)}>{waiting === 1 ? 'Read the report' : 'Read the reports'}</button>
        </div>
      )}
      {list.slice(0, 3).map((n) => (
        <div key={n.id} className="rn-one" role="status">
          <p>{newsLine(n)}</p>
          <button type="button" className="icon-btn" aria-label="Close this notice" data-tip="Close" onClick={() => void newsRead(n.id).catch(() => {})}><UiIcon name="close" size={16} /></button>
        </div>
      ))}
    </div>
  );
}
