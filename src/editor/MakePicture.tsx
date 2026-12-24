import { useEffect, useId, useRef, useState } from 'react';
import { AiLive } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { IMAGE_STYLES } from '../lib/mediaBrief';
import { AiButton } from '../components/AiMark';
import { useAiActivity } from '../components/AiActivity';
import { AiActions, AiExamples, AiField, AiNotice } from '../ai/kit';
import { teacherPanel } from '../ai/teacherPanel';
import './make-picture.css';

// “Make a picture with AI” in the picture window, the same in class lessons, lesson files, Collab
// documents and activity cards: describe the picture, choose a look, see it, then use it or try again.
// The server (functions/ai/brief-image.js) checks who is asking, counts it in their allowance and makes
// it; nothing is saved until the teacher uses the picture.

const LONGEST = 1500;
const EXAMPLES = ['A busy street market on a sunny morning', 'Two friends cooking dinner in a small kitchen', 'A woman waiting for a bus in the rain'];
const make = liveCallable<{ brief: { style: string; scene: string; alt: string; size: string } }, { data: string }>('briefImage', { timeout: 250000 });

// What the server says about allowances and access is for the teacher to read; anything else gets our own words.
function said(e: unknown) {
  const code = String((e as { code?: string })?.code ?? '').replace('functions/', '');
  const kept = ' Your description is still here.';
  if (['resource-exhausted', 'permission-denied', 'unauthenticated'].includes(code) && e instanceof Error) return e.message + kept;
  return 'We couldn’t make that picture just now. Check your connection and try again.' + kept;
}

/** The words for screen readers, from the description: one line, not too long. */
export const altFrom = (description: string) => {
  const line = description.replace(/\s+/g, ' ').trim();
  return line.length <= 250 ? line : line.slice(0, 249).replace(/\s+\S*$/, '') + '…';
};

function MakePicturePanel({ onUse }: { onUse: (blob: Blob, alt: string) => Promise<void> }) {
  const [text, setText] = useState('');
  const [look, setLook] = useState('photo');
  const [busy, setBusy] = useState<'' | 'making' | 'adding'>('');
  const [error, setError] = useState('');
  const [made, setMade] = useState<{ url: string; blob: Blob; alt: string } | null>(null);
  const id = useId();
  const use = useRef<HTMLButtonElement>(null);
  const live = useLiveAi();
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);
  useEffect(() => { if (made) use.current?.focus(); }, [made]);
  useAiActivity({ inWindow: true, active: busy === 'making', title: 'Picture', detail: 'Making your picture…', error });

  const run = async () => {
    const scene = text.trim();
    if (!scene || busy) return;
    setBusy('making');
    setError('');
    try {
      const alt = altFrom(scene);
      const { data } = await live.run(make, { brief: { style: look, scene, alt, size: '4:3' } });
      const blob = await (await fetch(data.data)).blob();
      if (here.current) setMade({ url: URL.createObjectURL(blob), blob, alt });
    } catch (e) {
      if (here.current && !wasStopped(e)) setError(said(e));
    } finally {
      if (here.current) setBusy('');
    }
  };
  const add = async () => {
    if (!made || busy) return;
    setBusy('adding');
    setError('');
    try {
      await onUse(made.blob, made.alt);
    } catch {
      if (here.current) setError('We couldn’t add the picture. Check your connection and try again. The picture is still here.');
    } finally {
      if (here.current) setBusy('');
    }
  };

  return (
    <section className="mkp" aria-label="Make a picture with AI">
      {made && busy !== 'making' && (
        <figure className="mkp-made">
          <img src={made.url} alt={made.alt} />
          <figcaption>
            <span role="status">Your picture is ready. Check it before you use it.</span>
            <span className="mkp-made-acts">
              <button type="button" className="btn" disabled={!!busy || !text.trim()} onClick={() => void run()}>Try again</button>
              <button ref={use} type="button" className="btn primary" disabled={!!busy} onClick={() => void add()}>{busy === 'adding' ? 'Adding…' : 'Use this picture'}</button>
            </span>
          </figcaption>
        </figure>
      )}
      {busy === 'making' && <AiLive live={live} {...suiteWork.picture} />}
      {error && <AiNotice kind="error">{error}</AiNotice>}
      <AiField label="Describe the picture" hint="Say who or what is in it, where they are and what’s happening.">
        <textarea rows={3} maxLength={LONGEST} value={text} disabled={!!busy} placeholder="For example, a family having a picnic by a lake" onChange={(e) => { setText(e.target.value); setError(''); }} />
      </AiField>
      {!text && !made && <AiExamples examples={EXAMPLES} disabled={!!busy} onPick={setText} />}
      <fieldset className="mkp-looks" disabled={!!busy}>
        <legend>Choose a look</legend>
        {IMAGE_STYLES.map((s) => (
          <label key={s.key} className={look === s.key ? 'on' : ''}>
            <input type="radio" name={id + 'look'} value={s.key} checked={look === s.key} onChange={() => setLook(s.key)} />
            <span><b>{s.name.replace('Suite ', '')}</b><small>{s.about}</small></span>
          </label>
        ))}
      </fieldset>
      {!made && busy !== 'making' && (
        <AiActions note="Uses your AI allowance.">
          <AiButton type="button" className="btn primary" credits={1} disabled={!text.trim()} onClick={() => void run()}>Make the picture</AiButton>
        </AiActions>
      )}
      {made && busy !== 'making' && <p className="aik-actions-note">Change the description or the look, then choose Try again for a new picture. Each picture uses your AI allowance.</p>}
    </section>
  );
}

export const MakePicture = teacherPanel(MakePicturePanel);
