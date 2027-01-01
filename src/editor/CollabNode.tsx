import { useTaskHasWay } from '../lib/followWay';
import { later } from '../components/later';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { ROLES, modesFor, noteClass, useMyDocs, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import { db } from '../lib/firebase';
import { useEditorClass } from './context';
import { newId } from '../lib/tasks';
import { useHasComments } from '../collab/commentReaders';
import { NEW_DOC_PT } from '../collab/documentLayout';
import { useGroupSets } from '../lib/groups';
import { NoteEditor } from '../components/NoteEditor';
import type { CollabAttrs } from '../collab/CollabTask';
import type { CollabMode } from '../collab/suggest';
import { useAuth } from '../lib/auth';
import { deleteWithUndo } from './deleteWithUndo';
import { elementAct, registerElement } from './elementKinds';
import { PCheck, PField, PFold, PHint, PSelect } from './ElementPanel';
import { withRest } from './AtRest';
const CollabTask = later(() => import('../collab/CollabTask').then((m) => m.CollabTask), true); // it brings the whole document editor

// "Collaborate": a document the class writes together, live. The block holds the settings;
// the writing lives in the shared document, kept with the class (and listed in the archive).

export type CollabEntry = { id: string; title: string; kind: string; scope: string; at?: unknown };
/** What the document begins with, kept with the class too: learners who can only suggest have it started for them (functions/collab/suggest.js). */
const startWith = (a: CollabAttrs) => { const start = a.start ? JSON.stringify(a.start) : ''; return { start: start.length < 400_000 ? start : '', textSize: a.textSize ?? null }; };
export const registryCol = (classId: string) => collection(db, 'classes', classId, 'collabs');

// The writing itself, live, in the task: opened from the settings (“Open the class document”) until the item is left.
function CollabView({ node, deleteNode, editor, selected }: NodeViewProps) {
  const { classId, classmates } = useEditorClass();
  const a = node.attrs as CollabAttrs;
  if (a.kind === 'slides')
    return (
      <NodeViewWrapper className={'block-node co-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
        <p className="hint" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>ELT Suite no longer has slides, so learners don’t see these.<button type="button" className="btn small-btn" onClick={() => deleteWithUndo(deleteNode, editor)}>Delete the slides</button></p>
      </NodeViewWrapper>
    );
  return (
    <NodeViewWrapper className={'block-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      {classId && <CollabTask a={a} classId={classId} teacher classmates={classmates} />}
    </NodeViewWrapper>
  );
}

function CollabSettings({ attrs, update, pos }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void; pos: number }) {
  const { classId } = useEditorClass();
  const a = attrs as unknown as CollabAttrs;
  const sets = useGroupSets(classId);
  const hasWay = useTaskHasWay();
  const [choosing, setChoosing] = useState<CollabEntry[] | null>(null);
  const [fromFiles, setFromFiles] = useState(false);
  const { user } = useAuth();
  // Every shared document is listed with its class, so it can be found and continued later.
  const modes = a.modes ?? [], modeKey = modes.join(',');
  useEffect(() => {
    if (!classId || !a.docKey) return;
    setDoc(doc(registryCol(classId), a.docKey), { title: a.title || 'Shared document', kind: a.kind, scope: a.scope, groupSet: a.groupSet || '', modes: a.modes ?? ['edit'], fileDoc: a.fileDoc || '', ...startWith(a), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, a.docKey, a.title, a.kind, a.scope, a.groupSet, modeKey, a.fileDoc]);
  if (a.kind === 'slides') return null;
  // Suggesting and commenting go together.
  if (attrs.alone) return <section className="el-sec"><div className="el-sec-body">
    <button type="button" className="btn small-btn el-wide" disabled={!classId} onClick={() => elementAct(pos, 'open')}>{a.scope === 'class' ? 'Open the class document' : 'Open the documents'}</button>
    <PCheck on={!!a.download} tip="As Word or PDF" set={(v) => update({ download: v })}>Learners can download it</PCheck>
    <PHint>{`Learners ${modes.includes('edit') ? 'write in it' : modes.includes('suggest') ? 'suggest changes and comment' : 'read it'}. To change this, delete the document from the class and add it again.`}</PHint>
  </div></section>;
  const can = (on: boolean, both: CollabMode[]) => update({ modes: on ? [...new Set([...modes, ...both])] : modes.filter((x) => !both.includes(x)) });
  const whole = a.scope === 'class';
  const earlier = async () => {
    const s = await getDocs(registryCol(classId)).catch(() => null);
    setFromFiles(false);
    setChoosing((s?.docs ?? []).map((d) => ({ id: d.id, ...(d.data() as Omit<CollabEntry, 'id'>) })).filter((d) => d.id !== a.docKey));
  };
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PField label="Name" value={a.title ?? ''} set={(v) => update({ title: v })} placeholder="Our class story" />
        {/* In a lesson taught live, who writes together is the task's own choice, under Teach live. */}
        {(!hasWay || !!a.fileDoc) && <>
          <PSelect label="Who writes together" value={a.scope} options={[['class', 'The whole class'], ['group', 'Each group'], ['solo', 'Each learner, then their group']]} set={(v) => update({ scope: v })} />
          {!whole && sets.length > 0 && <PSelect label="Groups" value={a.groupSet ?? ''} options={[['', 'The first group set'], ...sets.map((s) => [s.id, s.name] as const)]} set={(v) => update({ groupSet: v })} />}
        </>}
        <button type="button" className="btn small-btn el-wide" disabled={!classId} onClick={() => elementAct(pos, 'open')}>{whole ? 'Open the class document' : 'Open the documents'}</button>
      </div></section>
      <section className="el-sec" aria-label="Learners can"><h3 className="el-sec-title">Learners can</h3><div className="el-sec-body">
        <PCheck on={modes.includes('edit')} set={(v) => can(v, ['edit'])}>Write in it</PCheck>
        <PCheck on={modes.includes('suggest')} set={(v) => can(v, ['suggest', 'comment'])}>Suggest changes and comment</PCheck>
        <PCheck on={!!a.download} tip="As Word or PDF" set={(v) => update({ download: v })}>Download it</PCheck>
        <PSelect label="It opens" value={a.display} options={[['inline', 'In the task'], ['expand', 'In the task, with a full-screen button'], ['full', 'Over the whole screen']]} set={(v) => update({ display: v })} />
      </div></section>
      <PFold title="Starting text" now={a.start ? 'Added' : 'An empty page'}>
        <NoteEditor value={a.start} onChange={(v) => update({ start: v })} placeholder="A heading, questions to answer, a text to improve…" />
        <PHint>{whole ? 'Learners see your words when they first open the document.' : a.scope === 'group' ? 'Each group’s document begins with them.' : 'Each learner’s document begins with them.'}</PHint>
      </PFold>
      <PFold title="Use another document" now={a.fileDoc ? 'From My Files' : undefined}>
        <button type="button" className="btn small-btn el-wide" disabled={!classId} onClick={() => (choosing ? setChoosing(null) : void earlier())}>One this class wrote before</button>
        {choosing && (choosing.length ? <span className="el-letters">{choosing.map((d) => <button key={d.id} type="button" onClick={() => (update({ docKey: d.id, title: a.title || d.title, scope: d.scope || a.scope, textSize: null }), setChoosing(null))}>{d.title}</button>)}</span> : <PHint>This class has no other shared documents yet.</PHint>)}
        <button type="button" className="btn small-btn el-wide" disabled={!classId} onClick={() => { setChoosing(null); setFromFiles((x) => !x); }}>One from My Files</button>
        {fromFiles && user && (
          <FromFiles
            uid={user.uid}
            onCancel={() => setFromFiles(false)}
            onPick={async (d, role) => {
              update({ docKey: d.docKey, title: d.title, kind: d.kind, scope: 'class', modes: modesFor(role).filter((m) => m !== 'view' || role === 'view'), fileDoc: d.id, textSize: d.textSize ?? null });
              const cn = await getDoc(doc(db, 'classes', classId)).then((x) => String(x.data()?.name ?? 'A class')).catch(() => 'A class');
              await noteClass(d, classId, cn, role).catch(() => {});
              setFromFiles(false);
            }}
          />
        )}
        <button type="button" className="btn small-btn el-wide" onClick={() => update({ docKey: newId(), textSize: NEW_DOC_PT })}>A new, empty one</button>
      </PFold>
    </>
  );
}

export const CollabBlock = Node.create({
  name: 'collab',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: '' },
    docKey: { default: '' },
    kind: { default: 'doc' },
    title: { default: '' },
    scope: { default: 'group' },
    groupSet: { default: '' },
    modes: { default: ['edit', 'suggest', 'comment'] },
    display: { default: 'expand' },
    download: { default: true },
    start: { default: null },
    ownSlides: { default: false },
    fileDoc: { default: '' },
    /** On its own in the class (src/beside/give.ts): what learners do with it was chosen when it was added. */
    alone: { default: false, renderHTML: () => ({}) },
    // A document started since they begin at 10.5 pt; older ones have none and stay as they are.
    textSize: { default: null },
  }),
  parseHTML: () => [{ tag: 'div[data-collab]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-collab': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(CollabView, 'Shared document', { ownPanel: true, inPlaceAct: 'open', empty: (n) => (n.attrs.kind === 'slides' ? 'ELT Suite no longer has slides, so learners don’t see these. You can delete the slides.' : '') })),
});

export const newCollab = () => ({ type: 'collab', attrs: { id: newId(), docKey: newId(), kind: 'doc', title: '', scope: 'group', groupSet: '', modes: ['edit', 'suggest', 'comment'], display: 'expand', download: true, start: null, textSize: NEW_DOC_PT } });

// A document from the teacher's files, added to a lesson: everyone in the class gets access, so
// the teacher confirms that and chooses what learners can do.
function FromFiles({ uid, onPick, onCancel }: { uid: string; onPick: (d: SharedDoc, role: DocRole) => void; onCancel: () => void }) {
  const { mine } = useMyDocs(uid);
  const [d, setD] = useState<SharedDoc | null>(null);
  const [role, setRole] = useState<DocRole>('comment'), said = useHasComments(d?.docKey);
  return (
    <div className="co-choose co-files">
      {!d ? (
        <>
          <span className="hint">{mine === null ? 'Opening your files…' : mine.length ? 'Choose a document from your files.' : 'There are no documents in your files yet. Make one in Collab.'}</span>
          {(mine ?? []).filter((x) => x.kind === 'doc').map((x) => (
            <button key={x.id} type="button" className="ap-chip" onClick={() => setD(x)}>
              {x.title}
            </button>
          ))}
          <button type="button" className="btn link" onClick={onCancel}>
            Cancel
          </button>
        </>
      ) : (
        <div className="co-warn" role="alertdialog" aria-label="Give the class access">
          <b>Everyone in this class will be able to open “{d.title}”.</b>
          <span className="hint">The colleagues and learners you shared it with can still open it. What can learners in this class do?</span>
          <span className="dp-roles" role="radiogroup" aria-label="What learners can do">
            {ROLES.map((r) => (
              <button key={r.k} type="button" role="radio" aria-checked={role === r.k} className={role === r.k ? 'on' : ''} onClick={() => setRole(r.k)}>
                <b>{r.label}</b>
                <span className="hint">{r.about}</span>
              </button>
            ))}
          </span>
          {said && role !== 'view' && <span className="hint" role="status">This document has comments, and learners can read them. With “Can view” they can’t.</span>}
          <span className="co-warn-acts">
            <button type="button" className="btn" onClick={() => setD(null)}>
              Back
            </button>
            <button type="button" className="btn primary" onClick={() => onPick(d, role)}>
              Give the class access
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

registerElement('collab', { name: (n) => (n.attrs.kind === 'slides' ? 'Shared slides' : 'Shared document'), hasPanel: (n) => n.attrs.kind !== 'slides', Panel: ({ node, update, pos }) => <CollabSettings attrs={node.attrs} update={update} pos={pos} /> });
