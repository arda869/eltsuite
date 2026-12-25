import { useLayoutEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer, questionCount } from '../components/TaskRenderer';
import { LocalActivityMode } from '../communicative/LocalActivity';
import type { LessonStyle } from '../lib/lessonStyle';
import { ExamPartLine } from './examStyle';
import { YoungInstr } from './young';
import './youngLesson.css';
import './examLesson.css';
import './themeLayers.css';
import './density.css';

// One task as learners see it in a lesson style, made small: the same words in every style, so only the look differs.
// It is drawn by the lesson's own parts, so it is always true to them, in the class colour around it.

const TITLE = 'Weekend plans', INSTRUCTION = 'Read and choose.';
const q = (id: string, prompt: string, options: string[]): JSONContent => ({ type: 'mcq', attrs: { id, prompt, options, correct: 0 } });
const TASK: JSONContent = { type: 'doc', content: [q('style-1', 'Mia ______ to the beach on Saturday.', ['is going', 'goes', 'went']), q('style-2', 'What ______ on Sunday?', ['are you doing', 'do you', 'you do'])] };
const ANSWERS = { 'style-1': 0 };
const WIDE = 370;

export default function StyleSample({ style }: { style: LessonStyle }) {
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / WIDE);
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const young = style === 'young', instruction = <p className="task-instr">{INSTRUCTION}</p>;
  return (
    <span className="lesson-style-sample" ref={box} aria-hidden="true" {...{ inert: '' }}>
      <div className="task-frame" data-lesson-style={style} style={{ width: WIDE, transform: `scale(${scale})` }}>
        <div className="frame-inner">
          <div className="frame-head">
            {style === 'exam' && <ExamPartLine n={1} count={questionCount(TASK)} />}
            <h1 className="task-title">{young && <span className="yl-activity-number">1</span>}{TITLE}</h1>
            {young ? <YoungInstr content={TASK} instructions={INSTRUCTION}>{instruction}</YoungInstr> : instruction}
          </div>
          <div className="frame-body"><LocalActivityMode.Provider value={true}><TaskRenderer content={TASK} responses={ANSWERS} teacher /></LocalActivityMode.Provider></div>
        </div>
      </div>
    </span>
  );
}
