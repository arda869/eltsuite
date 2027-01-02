import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskEditor, type TaskEditorApi } from '../../editor/TaskEditor';
import { borrowElementTab, elementTab, frontElementTab, useElementTab } from '../../editor/elementTabCore';
import { AddIcon } from '../../editor/AddIcon';
import { TaskRenderer } from '../../components/TaskRenderer';
import { Window, WinFoot } from '../../components/Window';
import { Chevron } from '../../components/Chevron';
import { UiIcon } from '../../components/UiIcon';
import { openMenuAt, type MenuItem } from '../../components/ContextMenu';
import { PCheck, PSection } from '../../editor/ElementPanel';
import { usePhone } from '../../lib/useMedia';
import { keyWithSame } from '../../lib/keptPlaces';
import { isGame, questionIds, scoreTask, splitKey, type AnswerKey } from '../../lib/questions';
import { handsIn } from '../../lib/lessonEnd';
import { newId, type Responses } from '../../lib/tasks';
import { QuestionFoot } from './QuestionFoot';
import { IN_SENTENCE, missingIn, plain, stemOf, trimmed, wrote, type AskDraft, type AskOne } from './ask';
import { ANYTHING, FRONT, kindName, REST, startOf } from './kinds';
import { ImportTasksDialog } from '../../components/ImportTasksDialog';
import { fitsMessage, tasksAsQuestions } from './fromLesson';
import './ask.css';

type Props = {
  /** What was left in it the last time. */
  draft: AskDraft | null;
  onDraft: (d: AskDraft | null) => void;
  /** “Send to Mia”. */
  sendLabel: string;
  /** Whose question the learners see it as, in “As a learner”. */
  from: string;
  /** A group: whether the others see the answers is a setting. Who they are: learners, or colleagues. */
  group: 'learners' | 'people' | null;
  space: string;
  people: { id: string; name: string }[];
  /** A teacher can take a question from a lesson. */
  teacher: boolean;
  /** The chat’s own class, where its lessons are looked for first. */
  fromClass: string;
  /** Sends it. It says why it couldn't, or '' when it did. */
  onSend: (content: JSONContent, share: boolean) => Promise<string>;
  onClose: () => void;
};

const newOne = (kind = 'radio', stem: JSONContent[] = []): AskOne => {
  const doc = startOf(kind, stem);
  return { id: newId(), kind, kinds: doc ? { [kind]: { doc, blank: plain(startOf(kind, [])!) } } : {} };
};

/** “Ask a question”: one window for the questions in a message. They are written with the lesson editor's own parts,
 *  its settings are the lesson editor's settings, and “As a learner” is what learners get. */
export function AskQuestion({ draft, onDraft, sendLabel, from, group, space, people, teacher, fromClass, onSend, onClose }: Props) {
  const phone = usePhone();
  const [state, setState] = useState<AskDraft>(() => draft ?? { qs: [newOne()], at: 0, share: true });
  const { qs, at, share } = state, q = qs[at] ?? qs[0], now = q.kinds[q.kind];
  const [seeing, setSeeing] = useState(false), [settings, setSettings] = useState(false);
  const [says, setSays] = useState(''), [busy, setBusy] = useState(false);
  const api = useRef<TaskEditorApi | null>(null);

  // Kept as it is written, so closing the window, or the page, loses nothing.
  const latest = useRef(state); latest.current = state;
  const keep = useRef(onDraft); keep.current = onDraft;
  const sent = useRef(false);
  const store = () => { if (!sent.current) keep.current(latest.current.qs.some(wrote) ? latest.current : null); };
  useEffect(() => { const t = window.setTimeout(store, 250); return () => window.clearTimeout(t); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSays(''); }, [state]);
  const close = () => { store(); onClose(); };

  const change = (one: AskOne) => setState((s) => ({ ...s, qs: s.qs.map((x) => (x.id === one.id ? one : x)) }));
  const wroteDoc = (id: string, kind: string) => (doc: JSONContent) => setState((s) => ({ ...s, qs: s.qs.map((x) => (x.id === id ? { ...x, kinds: { ...x.kinds, [kind]: { blank: x.kinds[kind]?.blank, doc } } } : x)) }));

  // The question's words are where writing starts, also after another kind or another question is chosen.
  const typeNow = () => window.setTimeout(() => {
    const ed = api.current?.editor;
    if (ed && !ed.isDestroyed) ed.commands.focus(Math.max(1, ed.state.doc.firstChild!.nodeSize - 1));
  }, 60);
  const pickKind = (kind: string) => {
    setSettings(false);
    if (kind !== q.kind) {
      // The words above the question go with it, unless this kind has words of its own from before.
      const stem = stemOf(now?.doc), doc = startOf(kind, stem);
      const kept = q.kinds[kind], stale = kept && plain(kept.doc) === kept.blank;
      change({ ...q, kind, kinds: kept && !stale ? q.kinds : doc ? { ...q.kinds, [kind]: { doc, blank: plain(startOf(kind, [])!) } } : (({ [kind]: _gone, ...rest }) => rest)(q.kinds) }); // eslint-disable-line @typescript-eslint/no-unused-vars
    }
    typeNow();
  };
  const go = (i: number) => { setSettings(false); setState((s) => ({ ...s, at: i })); typeNow(); };
  const another = () => { setSeeing(false); setSettings(false); setState((s) => ({ ...s, qs: [...s.qs, newOne(q.kind === ANYTHING ? 'radio' : q.kind)], at: s.qs.length })); typeNow(); };
  const remove = (i: number) => { setSettings(false); setState((s) => ({ ...s, qs: s.qs.filter((_, k) => k !== i), at: Math.max(0, s.at >= i ? s.at - 1 : s.at) })); typeNow(); };

  // Tasks from a lesson: each is a question of the message. The first takes the place of a question with nothing written in it.
  const [picking, setPicking] = useState(false);
  const useTasks = async (classId: string, itemId: string, ids: string[]) => {
    const docs = await tasksAsQuestions(classId, itemId, ids, space);
    const more = docs.map((doc): AskOne => ({ id: newId(), kind: ANYTHING, kinds: { [ANYTHING]: { doc, blank: plain({ type: 'doc', content: [] }) } } }));
    setState((s) => { const qs = s.qs.filter((x) => x.id !== q.id || wrote(x)); return { ...s, qs: [...qs, ...more], at: qs.length }; });
    typeNow();
  };

  // A kind the editor makes by itself is put under the question's words once the editor is there.
  const stem = useRef<JSONContent[]>([]);
  if (now) stem.current = stemOf(now.doc);
  const got = (kind: string, id: string) => (a: TaskEditorApi | null) => {
    api.current = a;
    if (!a || q.kinds[kind] || q.id !== id) return;
    window.setTimeout(() => {
      const ed = a.editor;
      if (ed.isDestroyed) return;
      const words = stem.current;
      ed.commands.setContent({ type: 'doc', content: [{ type: 'paragraph' }, { type: 'paragraph' }] });
      ed.commands.focus('end');
      a.add(kind);
      const blank = plain(ed.getJSON());
      if (words[0]?.content) ed.commands.insertContentAt(1, words[0].content);
      setState((s) => ({ ...s, qs: s.qs.map((x) => (x.id === id ? { ...x, kinds: { ...x.kinds, [kind]: { doc: ed.getJSON(), blank } } } : x)) }));
      typeNow();
    }, 0);
  };

  const rest = (): MenuItem[] => [
    ...REST.map((k): MenuItem => ({ label: kindName(k), checked: q.kind === k, onClick: () => pickKind(k) })),
    'sep',
    { label: 'Something else…', checked: q.kind === ANYTHING, onClick: () => { pickKind(ANYTHING); window.setTimeout(() => api.current?.gallery('questions'), 160); } },
  ];

  const whole = useMemo<JSONContent>(() => ({ type: 'doc', content: qs.flatMap((x) => (x.kinds[x.kind] ? trimmed(x.kinds[x.kind].doc) : [])) }), [qs]);
  const send = async () => {
    if (busy) return;
    const short = qs.findIndex((x) => missingIn(x.kinds[x.kind]?.doc ?? {}, x.kind));
    if (short >= 0) {
      const why = missingIn(qs[short].kinds[qs[short].kind]?.doc ?? {}, qs[short].kind);
      setSeeing(false);
      setSettings(false);
      if (short !== at) go(short);
      return void window.setTimeout(() => setSays((qs.length > 1 ? `Question ${short + 1}: ` : '') + why), 0);
    }
    setBusy(true);
    const why = await onSend(whole, share);
    setBusy(false);
    if (why) return setSays(why);
    sent.current = true;
    onDraft(null);
    onClose();
  };

  const front = FRONT.some((f) => f.key === q.kind);
  const addOne = IN_SENTENCE.includes(q.kind) ? (q.kind === 'dropdown' ? 'Add a choice' : 'Add a gap') : q.kind === ANYTHING ? 'Add a question or anything else…' : '';
  const more = <button type="button" className="btn aq-another" onClick={another}><UiIcon name="plus" size={16} />Add another question</button>;
  const note = says ? <span className="aq-says" role="alert">{says}</span> : busy ? 'Sending your message…' : '';
  return (
    <Window title="Ask a question" steady className={'aq-win' + (seeing ? ' is-seeing' : '')} bodyClassName="aq-body" onClose={close} initial=".aq-doc .ProseMirror"
      headActions={(
        <button type="button" className={'btn aq-see' + (seeing ? ' on' : '')} aria-pressed={seeing} aria-label="As a learner" data-tip={phone ? 'As a learner' : undefined} onClick={() => { setSettings(false); setSeeing(!seeing); }}>
          <UiIcon name="eye" size={18} />{!phone && 'As a learner'}
        </button>
      )}
      footer={(
        <WinFoot className="aq-send" note={<>{!phone && more}{note}</>}>
          {phone && <button type="button" className={'btn aq-set' + (settings ? ' on' : '')} aria-pressed={settings} onClick={() => { setSeeing(false); setSettings(!settings); }}><UiIcon name="settings" size={18} />Settings</button>}
          <button type="button" className="btn primary" disabled={busy} onClick={() => void send()}>{sendLabel}</button>
        </WinFoot>
      )}>
      <div className={'aq-left' + (seeing ? ' is-seeing' : '')} onKeyDownCapture={(e) => {
        // The keys that send a message, in this window too.
        if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing || !e.currentTarget.contains(e.target as Node)) return;
        e.preventDefault(); e.stopPropagation(); void send();
      }}>
        {seeing && <Learner content={whole} from={from} space={space} people={people} />}
        <div className="aq-write" hidden={seeing || (phone && settings)}>
          {qs.length > 1 && (
            <div className="aq-qs" role="group" aria-label="Questions in this message">
              {qs.map((x, i) => (
                <span key={x.id} className={'aq-q' + (x === q ? ' on' : '')}>
                  <button type="button" aria-pressed={x === q} onClick={() => go(i)}>Question {i + 1}</button>
                  {x === q && <button type="button" className="aq-q-x" aria-label={`Remove question ${i + 1}`} data-tip="Remove" onClick={() => remove(i)}><UiIcon name="close" size={14} /></button>}
                </span>
              ))}
            </div>
          )}
          <div className="aq-kinds" role="group" aria-label="Kind of question">
            {FRONT.map((f) => <button key={f.key} type="button" className={'aq-kind' + (q.kind === f.key ? ' on' : '')} aria-pressed={q.kind === f.key} onClick={() => pickKind(f.key)}><UiIcon name={f.icon} size={18} />{f.name}</button>)}
            <button type="button" className={'aq-kind' + (front ? '' : ' on')} aria-haspopup="menu" aria-label={front ? 'More kinds of question' : `${kindName(q.kind)}, more kinds of question`} onClick={(e) => openMenuAt(e.currentTarget, rest())}>
              {!front && q.kind !== ANYTHING && <AddIcon of={q.kind} size={18} />}{front ? 'More' : kindName(q.kind)}<Chevron />
            </button>
          </div>
          <div className={'aq-doc doc' + (!phone && !front && !IN_SENTENCE.includes(q.kind) ? ' aq-rests' : '')} data-plain-blanks={IN_SENTENCE.includes(q.kind) || q.kind === ANYTHING ? undefined : ''}>
            <TaskEditor asking compact handles={false} key={q.id + q.kind} label="Question" classId={space} classmates={people} placeholder={IN_SENTENCE.includes(q.kind) ? 'Write the sentence…' : 'Write the question…'}
              content={now?.doc ?? { type: 'doc', content: [{ type: 'paragraph' }] }} onChange={wroteDoc(q.id, q.kind)} onApi={got(q.kind, q.id)} />
            {addOne && <button type="button" className="aq-add" onMouseDown={(e) => e.preventDefault()} onClick={() => (q.kind === ANYTHING ? api.current?.gallery('questions') : api.current?.add(q.kind))}><UiIcon name="plus" size={16} />{addOne}</button>}
          </div>
          {teacher && !wrote(q) && <button type="button" className="aq-from-lesson btn link small" onClick={() => setPicking(true)}>Use a question from a lesson…</button>}
          {phone && more}
        </div>
      </div>
      <Settings hidden={seeing || (phone && !settings)} kind={q.kind}>
        {group && (
          <PSection title="After answering">
            <PCheck on={share} set={(v) => setState((s) => ({ ...s, share: v }))}>{group === 'learners' ? 'Learners see how the class answered' : 'Others see how everyone answered'}</PCheck>
          </PSection>
        )}
      </Settings>
      {picking && <ImportTasksDialog classId={fromClass} itemId="" title="" onClose={() => setPicking(false)} onStart={() => async () => {}}
        take={{ hint: 'Copy tasks with questions from any lesson or self-practice in your classes. Their pictures, sounds and answers come too.', empty: 'This lesson has no tasks that fit in a message.', fits: fitsMessage, use: useTasks }} />}
    </Window>
  );
}

/** The right of the window: the settings of the question, drawn by the lesson editor (editor/ElementBar.tsx). */
function Settings({ hidden, kind, children }: { hidden: boolean; kind: string; children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null), tab = useElementTab();
  // A lesson can be open behind a small chat window: its settings go back to it afterwards.
  const [was] = useState(elementTab);
  useEffect(() => borrowElementTab(host.current!, was), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab.name !== null && !tab.front) frontElementTab(true); }, [tab.name, tab.front]);
  return (
    <aside className="aq-pane" aria-label="Settings" hidden={hidden}>
      {children}
      <div className="aq-el" ref={host} />
      {tab.name === null && <p className="aq-none hint">{IN_SENTENCE.includes(kind) ? 'Add a gap or a choice, and its settings show here.' : kind === ANYTHING ? 'Add a question, and its settings show here.' : ''}</p>}
    </aside>
  );
}

/** The message as a learner gets it, to try. Nothing is kept. */
function Learner({ content, from, space, people }: { content: JSONContent; from: string; space: string; people: { id: string; name: string }[] }) {
  const { body, key } = useMemo(() => { const { content: body, key } = splitKey(content, false); return { body, key: keyWithSame(body, key) }; }, [content]);
  const qs = useMemo(() => questionIds(body).filter((x) => !isGame(x)), [body]);
  const [responses, setResponses] = useState<Responses>({}), [checked, setChecked] = useState<AnswerKey | null>(null);
  return (
    <div className="aq-learner">
      <p className="hint">What learners get. Try the question: nothing is sent.</p>
      <div className="aq-bub">
        <span className="aq-from">{from}</span>
        <div className="doc aq-card">
          <TaskRenderer content={body} responses={responses} onChange={(id, r) => setResponses((x) => ({ ...x, [id]: r }))} results={checked} classId={space} classmates={people} />
        </div>
        {qs.length > 0 && <QuestionFoot score={checked && scoreTask(qs, key, responses)} ready={Object.keys(responses).length > 0} handIn={handsIn(body, qs)} sentTo="Your teacher" onCheck={() => setChecked(key)} onAgain={() => { setChecked(null); setResponses({}); }} />}
      </div>
    </div>
  );
}
