import { newsRead, useReportNews, type News } from '../lib/safety';
import { UiIcon } from './UiIcon';
import './report.css';

export function newsLine(n: News) {
  if (n.kind === 'class') return `Someone in ${n.className || 'your class'} sent a report. ${n.school || 'The ELT Suite team'} is reading it.`;
  const thing = n.what === 'post' || n.what === 'board' ? 'post' : 'message';
  if (n.result === 'down') return `We read your report. We took the ${thing} down.`;
  if (n.result === 'stopped' || n.what === 'person' || n.what === 'call') return n.result === 'none' ? 'We read your report. Thank you for telling us.' : 'We read your report and did something about it.';
  return `We read your report. We didn’t take the ${thing} down.`;
}
/** At the top of the chats: how this person's reports ended, and reports from a teacher's classes. Closing one removes it. */
export function ReportNews({ me }: { me: string }) {
  const list = useReportNews(me);
  if (!list.length) return null;
  return (
    <div className="rn" role="status">
      {list.slice(0, 3).map((n) => (
        <div key={n.id} className="rn-one">
          <p>{newsLine(n)}</p>
          <button type="button" className="icon-btn" aria-label="Close this notice" data-tip="Close" onClick={() => void newsRead(n.id).catch(() => {})}><UiIcon name="close" size={16} /></button>
        </div>
      ))}
    </div>
  );
}
