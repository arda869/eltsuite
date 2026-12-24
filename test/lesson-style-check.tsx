import QRCode from 'qrcode';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { splitKey, mergeKey, questionIds, scoreTask, type AnswerKey, type Responses } from '../src/lib/questions';
import { TaskRenderer } from '../src/components/TaskRenderer';
import { TaskEditor, COMMANDS, SUITE_TYPES } from '../src/editor/TaskEditor';
import { parseSuiteScript } from '../src/lib/suiteScript';
import { toSuiteScript } from './old-suitescript';
import { fitContent } from '../src/editor/plainPaste';
import { guideForms } from '../src/lib/plain/guide';
import { withFormatting } from '../src/lib/plain/html';
import { readBlocks } from '../src/lib/plain/read';
import { sameContent } from '../src/lib/plain/same';
import { readTasks } from '../src/lib/plain/task';
import { writeBlocks } from '../src/lib/plain/write';

const plain = { fitContent, guideForms, withFormatting, readBlocks, sameContent, readTasks, writeBlocks };
import { fixture, exportFixture } from './lesson-style-fixture';
import { flattenTask } from '../src/lib/worksheet';
import { allVersionsHtml, worksheetHtml } from '../src/lib/worksheetHtml';
import { worksheetPdf } from '../src/lib/pdfMake';
import '../src/styles.css';
import '../src/cohesion.css';
import '../src/friday-ui.css';
import '../src/lessons/youngLesson.css';
import '../src/lessons/examLesson.css';
import '../src/lessons/themeLayers.css';

function Check() {
  const [style, setStyle] = useState('young');
  const [responses, setResponses] = useState<Responses>({});
  const [content, setContent] = useState(fixture);
  const [isTeacher, setTestTeacher] = useState(true);
  const [checkedKey, setCheckedKey] = useState<AnswerKey | null>(null);
  Object.assign(window, { setFixture: setContent, setTestTeacher, setTestResponses: setResponses, setCheckedKey, fixture, COMMANDS, SUITE_TYPES, parseSuiteScript, toSuiteScript, plain, splitKey, mergeKey, questionIds, scoreTask, exportFixture, flattenTask, worksheetHtml, allVersionsHtml, worksheetPdf, responses, codeFixture: async () => ({url:'https://example.org/p/abcdefghjkmn',svg: await QRCode.toString('https://example.org/p/abcdefghjkmn',{type:'svg',margin:0}),png:''}), soundFixture: async () => ({'style-recording': {url:'',svg:'',png:'',title:'Listen to the visit plan',video:false,script:['We will go on Monday.']}}) });
  return <div style={{ padding: 24, ['--accent' as string]: '#338399', ['--accent-text' as string]: '#216073' }}>
    <aside id="outside">Outside lesson</aside>
    <label>Fixture style <select value={style} onChange={e => setStyle(e.target.value)}><option value="adult">Adult</option><option value="young">Young learner</option><option value="exam">Exam Prep</option><option value="teen">Teenagers</option></select></label>
    <main className="task-frame" data-lesson-style={style} style={{ maxWidth: 920, margin: '20px auto' }}>
      <div className="frame-inner"><div className="frame-head"><h1 className="task-title"><span className="yl-activity-number">1</span>Planning a visit</h1><p className="task-instr">Read, choose and compare your ideas.</p></div>
      <div className="frame-body"><TaskRenderer content={content} responses={responses} results={checkedKey} teacher={isTeacher} onChange={(id, value) => setResponses(r => ({ ...r, [id]: value }))} /></div></div>
    </main>
    <div id="catalogue-editor"><TaskEditor content={{type:'doc',content:[{type:'paragraph'}]}} onChange={()=>{}} /></div>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Check />);
