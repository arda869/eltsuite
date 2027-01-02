import { MediaBlockSchema, InlineMediaSchema } from './mediaSchema';
import { later } from '../components/later';
import { NSelect } from '../components/Select';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps, type Editor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { registerElement, type BarChoice, type ElementProps } from './elementKinds';
import { clock, partOf, type Span } from '../lib/recordingPart';
import { PartPick } from '../media/PartPick';
import { tr } from '../lib/terms';
import { autoScript, isGap, scriptGapsLine } from '../lib/scriptGaps';
import { Plugin } from '@tiptap/pm/state';
import { ElementPanel, PCheck, PField, PFold, PHint, PSeg } from './ElementPanel';
import { useEditorClass } from './context';
import { archiveGet, archiveUpdate, setManifestScript, type ScriptLine } from '../lib/archive';
import { updateDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { caughtLabel, caughtTip, keepCaught, lastCaught } from '../lib/caughtChoice';
import { MediaPlayer, SCRIPT_MODES, type ScriptMode } from '../media/Player';
import type { MediaTab } from '../media/MediaDialog';
import { useMaker } from '../media/make/maker';
import { recordingEditorUrl } from '../lib/recordingScript';
import { useAuth } from '../lib/auth';
import { showToast } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { AppLogo } from '../components/AppGrid';
import './element-bar.css';
import './element-tab.css';
const MediaDialog = later(() => import('../media/MediaDialog').then((m) => m.MediaDialog));

// A sound or a video in a task, with an optional karaoke script. The media itself lives with the
// class ("media" is its id there); the script lives with it, and with the archive entry, so it is
// the same in every lesson that uses it.

export type MediaAttrs = { media: string; archiveId: string; kind: 'audio' | 'video'; title: string; scriptMode: ScriptMode; plays: number; mute?: string[]; space?: string; size?: string; /** Only this part of the recording. */ part?: Span | null };

// A new script for media in a class: through the archive when the teacher has it there, so
// every class that uses it gets the new script.
export async function saveScript(uid: string | undefined, classId: string, mediaId: string, archiveId: string, lines: ScriptLine[]) {
  const item = uid && archiveId ? await archiveGet(uid, archiveId).catch(() => null) : null;
  if (!item || !uid) return setManifestScript(classId, mediaId, lines);
  const here = (item.home?.classId === classId && item.home.mediaId === mediaId) || item.copies?.[classId] === mediaId;
  const it = here ? item : { ...item, copies: { ...(item.copies ?? {}), [classId]: mediaId } };
  if (!here) await updateDoc(doc(db, 'users', uid, 'archive', item.id), { copies: it.copies });
  await archiveUpdate(uid, it, { script: lines });
}

// The Settings panel and the bar ask the view for the windows it keeps (Replace) by this event.
const MEDIA_ACT = 'll:media-act';
const mediaAct = (pos: number) => window.dispatchEvent(new CustomEvent(MEDIA_ACT, { detail: { pos } }));
// Adding a sound or a video opens the window to choose one first, and nothing is in the text until something is
// chosen, as with pictures. The lesson's task editor answers (TaskEditor). True when a window opened; anywhere else
// an empty player goes in, with its own buttons.
export const ADD_MEDIA = 'll:add-media';
export const askForMedia = (editor: Editor, tab: MediaTab = 'archive') => !window.dispatchEvent(new CustomEvent(ADD_MEDIA, { cancelable: true, detail: { editor, tab } }));
const mediaSpace = (a: MediaAttrs, classId: string, uid?: string) => classId || a.space || (uid ? `user:${uid}` : '');
const editMedia = (a: MediaAttrs, space: string) => window.open(a.kind === 'video' ? `/media/video/file-${encodeURIComponent(a.archiveId || a.media)}?class=${encodeURIComponent(space)}&media=${encodeURIComponent(a.media)}` : recordingEditorUrl(space, a.media, a.archiveId), '_blank');

function MediaView({ node, updateAttributes, editor, getPos, selected }: NodeViewProps) {
  const { classId, lessonId } = useEditorClass();
  const { user, profile } = useAuth();
  const a = node.attrs as MediaAttrs;
  const inline = node.type.name === 'inlineMedia';
  const space = mediaSpace(a, classId, user?.uid);
  const [dialog, setDialog] = useState<MediaTab | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      if (typeof getPos === 'function' && getPos() === (e as CustomEvent<{ pos: number }>).detail.pos) setDialog('record');
    };
    window.addEventListener(MEDIA_ACT, on);
    return () => window.removeEventListener(MEDIA_ACT, on);
  }, [getPos]);
  const make = useMaker({ classId: space, lessonId, into: 'task', onPick: (p) => updateAttributes({ media: p.mediaId, archiveId: p.archiveId, kind: p.kind, title: p.title, part: null, space: classId ? '' : space }) });
  const label = a.kind === 'video' ? 'Video' : 'Recording';
  if (!editor.isEditable) return <NodeViewWrapper as={inline?'span':'div'} className={inline?'inline-media im-'+(a.size||'m'):'task-media'} contentEditable={false}><MediaPlayer inline={inline} classId={space} mediaId={a.media} title={a.title} scriptMode={a.scriptMode} plays={a.plays} part={partOf(a)} teaching={profile?.role==='teacher'} mute={a.mute??[]}/></NodeViewWrapper>;

  const start = (
    <div className="md-start">
      {(
        [
          ['archive', 'folder', 'My Files'],
          ['upload', 'upload', 'Upload sound or video'],
          ['link', 'link', 'YouTube or link'],
        ] as const
      ).map(([k, icon, l]) => (
        <button key={k} type="button" className="md-start-btn" onClick={() => setDialog(k)} disabled={!space}>
          <UiIcon name={icon} size={20} />
          {l}
        </button>
      ))}
      <span className="md-start-make" role="group" aria-label="Media Editor">
        <span className="md-start-app"><AppLogo k="media" size={20} /> Media Editor</span>
        <span>
          <button type="button" onClick={() => setDialog('record')} disabled={!space}><UiIcon name="mic" size={16} />A recording</button>
          <button type="button" onClick={() => setDialog('video')} disabled={!space}><UiIcon name="video" size={16} />A video</button>
        </span>
      </span>
      {!space && <span className="hint">You can add sounds and videos inside a class.</span>}
    </div>
  );
  return (
    <NodeViewWrapper as={inline ? 'span' : 'div'} className={(inline ? (a.media ? 'im-chip' : 'inline-media im-' + (a.size || 'm')) : 'block-node') + ' md-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      {!a.media ? (
        start
      ) : inline ? (
        // In a line, a video shows as a small chip while you edit. Learners see the player.
        <>
          <UiIcon name={a.kind === 'video' ? 'video' : 'mic'} size={14} />
          <span className="im-chip-t">{a.title || label}</span>
        </>
      ) : (
        <MediaPlayer inline={false} classId={space} mediaId={a.media} title={a.title} scriptMode={a.scriptMode} plays={a.plays} part={partOf(a)} teacher={profile?.role !== 'learner'} mute={a.mute ?? []} onMute={(m) => updateAttributes({ mute: m })} />
      )}
      {dialog && (
        <MediaDialog
          classId={space}
          tab={dialog}
          onMake={make}
          onClose={() => setDialog(null)}
          onPick={(p) => {
            updateAttributes({ media: p.mediaId, archiveId: p.archiveId, kind: p.kind, title: p.title, part: null, space: classId ? '' : space });
            setDialog(null);
            if (dialog !== 'archive' && dialog !== 'link') showToast('It’s in your task.');
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

/** The task uses only a part of the recording. The file stays as it is. */
function PartFold({ a, space, update }: { a: MediaAttrs; space: string; update: (x: Record<string, unknown>) => void }) {
  const part = partOf(a);
  return (
    <PFold title="Part to play" name="part" now={part ? `${clock(part.a)}–${clock(part.b)}` : 'All of the recording'}>
      <PartPick space={mediaSpace(a, space)} media={a.media} at={part} set={(x) => update({ part: x })} none={tr('Learners hear all of the recording.')} clear="Play all" cuts />
    </PFold>
  );
}

const gapsIn = (doc: PMNode) => { let found = false; doc.descendants((n) => { found ||= isGap(n); return !found; }); return found; };

function MediaPanel({ node, update, space, editor }: ElementProps) {
  const a = node.attrs as MediaAttrs & { notes?: boolean; caught?: boolean }, { test } = useEditorClass();
  const inline = node.type.name === 'inlineMedia';
  if (!a.media) return <ElementPanel sound={<PHint>Choose a sound or video first: from My Files, an upload, a recording or a link.</PHint>} />;
  return (<>
    <ElementPanel
      look={inline && a.kind === 'video' && (
        <PSeg label="Size" value={a.size || 'm'} options={[['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']] as const} set={(v) => update({ size: v })} />
      )}
      sound={
        <>
          <PField label="Name" value={a.title} placeholder={a.kind === 'video' ? 'Video' : 'Recording'} set={(v) => update({ title: v })} />
          <label className="el-field">
            <span className="el-label">Script</span>
            <NSelect value={a.scriptMode} onChange={(e) => update({ scriptMode: e.target.value, scriptAuto: false })}>
              {SCRIPT_MODES.map((m) => <option key={m.k} value={m.k}>{m.label}</option>)}
            </NSelect>
          </label>
          {test && a.scriptMode !== 'none' && <PHint>{tr(`Learners don’t see the script in this ${test}. They see it after you release the results.`)}</PHint>}
          {!inline && !test && scriptGapsLine(a, gapsIn(editor.state.doc)) && <PHint>{scriptGapsLine(a, gapsIn(editor.state.doc))}</PHint>}
          <label className="el-field">
            <span className="el-label">Number of plays</span>
            <NSelect value={a.plays} onChange={(e) => update({ plays: Number(e.target.value) })}>
              <option value={0}>As often as they like</option>
              <option value={1}>Once</option>
              <option value={2}>Twice</option>
              <option value={3}>Three times</option>
            </NSelect>
          </label>
          {a.kind !== 'video' && <PCheck on={!!a.caught} set={(on) => { keepCaught(on); update({ caught: on }); }} tip={caughtTip()}>{caughtLabel()}</PCheck>}
        </>
      }
      more={<PCheck on={!!a.notes} set={(on) => update({ notes: on })}>Allow comments at a moment in the sound or video, for feedback</PCheck>}
    />
    {a.kind !== 'video' && <PartFold {...{ a, space, update }} />}
  </>);
}

function mediaChoices({ node, pos, space, editor }: ElementProps): BarChoice[] {
  const a = node.attrs as MediaAttrs;
  if (!a.media) return [];
  return [
    // Play: the player's own button, so it plays and stops as it does for learners.
    { type: 'button', label: 'Play', quick: true, tip: 'Play or stop', run: () => {
      const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
      const button = dom?.querySelector<HTMLElement>('button[aria-label^="Play"], button[aria-label^="Pause"], button[aria-label^="Stop"]');
      const media = dom?.querySelector<HTMLMediaElement>('audio, video');
      if (button) button.click();
      else if (media) void (media.paused ? media.play() : media.pause());
    } },
    { type: 'button', label: 'Replace', quick: true, run: () => mediaAct(pos) },
    { type: 'button', label: 'Edit in Media Editor', run: () => editMedia(a, space || a.space || '') },
  ];
}
const mediaName = (node: PMNode) => (!node.attrs.media ? 'Sound or video' : node.attrs.kind === 'video' ? 'Video' : 'Recording');
registerElement('media', { name: mediaName, choices: mediaChoices, Panel: MediaPanel });
registerElement('inlineMedia', { name: mediaName, choices: mediaChoices, Panel: MediaPanel });
export const MediaBlock = MediaBlockSchema.extend({
  addNodeView:()=>ReactNodeViewRenderer(MediaView),
  // Gaps came into the task, or went: the script of a recording nobody has chosen for follows (scriptGaps.ts).
  addProseMirrorPlugins:()=>[new Plugin({ appendTransaction: (trs, _old, state) => {
    if (!trs.some((t) => t.docChanged)) return null;
    const auto: [number, PMNode][] = [];
    state.doc.descendants((n, pos) => { if (n.attrs.scriptAuto === true) auto.push([pos, n]); });
    if (!auto.length) return null;
    const gaps = gapsIn(state.doc), tr = state.tr;
    for (const [pos, n] of auto) { const mode = autoScript(n, gaps); if (mode) tr.setNodeMarkup(pos, undefined, { ...n.attrs, scriptMode: mode }); }
    return tr.docChanged ? tr : null;
  } })],
});

export const newMedia = () => ({ type: 'media', attrs: { media: '', archiveId: '', kind: 'audio', title: '', scriptMode: 'karaoke', scriptAuto: true, plays: 0, caught: lastCaught() } });

// Atomic inline node: can be placed inside any rich paragraph, including nested elements.
export const InlineMedia = InlineMediaSchema.extend({addNodeView:()=>ReactNodeViewRenderer(MediaView,{as:'span'})});
export const newInlineMedia = () => ({ type: 'inlineMedia', attrs: { ...newMedia().attrs, kind: 'video', scriptMode: 'none', scriptAuto: false, size: 'm' } });
