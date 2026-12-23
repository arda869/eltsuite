import { leaveLessonSession } from '../lib/lessonSession';
import './lessonEnd.css';

// For a learner who joined with a lesson code, once the teacher has ended the lesson. While their
// answers are still open they can look at the tasks again; later this is all there is.
export function LessonOver({ onBack }: { onBack?: () => void }) {
  return (
    <section className="le" aria-labelledby="lo-h">
      <h1 id="lo-h">This lesson has ended</h1>
      <div className="le-say" role="status"><p>Thank you for joining. Your teacher can see your answers.</p></div>
      <div className="le-acts">
        {onBack && <button type="button" className="btn primary" onClick={onBack}>Look at the tasks again</button>}
        <button type="button" className={'btn' + (onBack ? '' : ' primary')} onClick={() => void leaveLessonSession()}>Join another lesson</button>
      </div>
    </section>
  );
}
