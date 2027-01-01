import { leaveLessonSession } from '../lib/lessonSession';
import { EndPage } from './EndPage';
import { inCallLesson } from '../lib/callSeat';

// For a learner who joined with a lesson code, once the teacher has ended the lesson. While their
// answers are still open they can look at the tasks again; later this is all there is.
export function LessonOver({ onBack, young }: { onBack?: () => void; young?: boolean }) {
  return (
    <EndPage now="over" ring="tick" cheer young={young} title="This lesson has ended" say={<p>Thank you for joining. Your teacher can see your answers.</p>}
      acts={<>
        {onBack && <button type="button" className="btn primary" onClick={onBack}>Look at the tasks again</button>}
        {!inCallLesson && <button type="button" className={'btn' + (onBack ? '' : ' primary')} onClick={() => void leaveLessonSession()}>Join another lesson</button>}
      </>} />
  );
}
