import { useEffect, useRef, useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useAuth } from '../lib/auth';
import { mySurveys, noSurvey, takeSurvey, type LessonSurvey as Held, type SurveyChoice } from '../surveys/inLesson';
import { Asking, LessonSurvey } from '../surveys/LessonSurvey';
import { useEditorClass } from './context';
import { PHint } from './ElementPanel';
import { BAR_EDITORS, registerElement, type ElementProps } from './elementKinds';

// A survey made in the Surveys app, asked in a lesson. The teacher chooses it here; its questions are written in Surveys.

const heldIn = (attrs: Record<string, unknown>) => attrs as unknown as Held;

function Choose({ now, onTake }: { now: string; onTake: (a: Omit<Held, 'id'>) => void }) {
  const [list, setList] = useState<SurveyChoice[] | null>(null), [busy, setBusy] = useState(''), [wrong, setWrong] = useState('');
  useEffect(() => { let on = true; mySurveys().then((l) => on && setList(l), () => on && setWrong('We couldn’t open your surveys. Check your connection and try again.')); return () => void (on = false); }, []);
  const take = async (id: string) => { setBusy(id); setWrong(''); try { onTake(await takeSurvey(id)); } catch (e) { setWrong((e as { said?: string }).said ?? 'We couldn’t add that survey. Check your connection and try again.'); } setBusy(''); };
  return <div className="svl-choose">
    {wrong && <p className="error" role="alert">{wrong}</p>}
    {!list ? !wrong && <p className="hint" role="status">One moment…</p> : !list.length ? <p className="hint">No surveys yet. <a href="/surveys" target="_blank" rel="noopener">Make one in Surveys</a>, then choose it here.</p>
      : <ul>{list.map((s) => <li key={s.id}><button type="button" aria-pressed={s.id === now} disabled={!!busy} onClick={() => void take(s.id)}><b>{s.title}</b><small>{busy === s.id ? 'Adding…' : s.n === 1 ? '1 question' : `${s.n} questions`}</small></button></li>)}</ul>}
  </div>;
}

function Settings({ node, update }: Pick<ElementProps, 'node' | 'update'>) {
  const a = heldIn(node.attrs), { classId, lessonId } = useEditorClass(), { user } = useAuth(), [other, setOther] = useState(false), inClass = !!classId && !classId.includes(':');
  if (!a.survey || other) return <section className="el-sec"><div className="el-sec-body"><Choose now={a.survey} onTake={(got) => { update(got as unknown as Record<string, unknown>); setOther(false); }} />{other && <button type="button" className="btn small-btn" onClick={() => setOther(false)}>Cancel</button>}</div></section>;
  return <section className="el-sec"><div className="el-sec-body svl-set">
    <p className="svl-name"><b>{a.title}</b></p>
    {inClass ? <Asking attrs={a} classId={classId} itemId={lessonId} pane /> : <PHint>When this lesson is in a class, you can ask the class here.</PHint>}
    <p className="svl-row">{user?.uid === a.owner && <a className="btn small-btn" href={`/doc/${a.survey}`} target="_blank" rel="noopener">Open in Surveys</a>}<button type="button" className="btn small-btn" onClick={() => setOther(true)}>Choose another survey</button></p>
    <PHint>{a.anonymous ? 'It is anonymous, so it isn’t printed. A printed page would show whose it is.' : 'It prints with its questions. Answers on paper aren’t counted.'}</PHint>
  </div></section>;
}

function View({ node, editor, getPos, updateAttributes, selected }: NodeViewProps) {
  const a = heldIn(node.attrs), { user } = useAuth(), read = useRef(false);
  // The questions for paper are the ones it has now. This is no step to undo.
  useEffect(() => {
    if (read.current || !a.survey || !editor.isEditable || user?.uid !== a.owner) return;
    read.current = true;
    void takeSurvey(a.survey).then((got) => {
      const at = typeof getPos === 'function' ? getPos() : undefined, was = typeof at === 'number' && !editor.isDestroyed ? editor.state.doc.nodeAt(at) : null;
      if (!was || was.type.name !== 'askSurvey' || was.attrs.survey !== a.survey) return;
      const next = { ...was.attrs, ...got };
      if (JSON.stringify(next) !== JSON.stringify(was.attrs)) editor.view.dispatch(editor.state.tr.setNodeMarkup(at!, undefined, next).setMeta('addToHistory', false));
    }, () => {});
  }, [a.survey, a.owner, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return <NodeViewWrapper className={'block-node svl-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
    {a.survey || BAR_EDITORS.has(editor) ? <LessonSurvey attrs={a} still /> : <Settings node={node} update={updateAttributes} />}
  </NodeViewWrapper>;
}

export const AskSurveyNode = Node.create({
  name: 'askSurvey', group: 'block', atom: true, draggable: true,
  addAttributes: () => Object.fromEntries(Object.entries(noSurvey()).map(([k, v]) => [k, { default: k === 'id' ? null : v }])),
  parseHTML: () => [{ tag: 'div[data-ask-survey]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-ask-survey': '' })],
  addNodeView: () => ReactNodeViewRenderer(View),
});
export const newAskSurvey = () => ({ type: 'askSurvey', attrs: noSurvey() });
registerElement('askSurvey', { name: 'Survey', ownStart: true, Panel: Settings, empty: (n) => !n.attrs.survey });
