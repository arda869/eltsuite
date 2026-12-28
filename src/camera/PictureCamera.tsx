import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { buzz } from '../lib/buzz';
import { useBackCloses } from '../lib/touch';
import { UiIcon } from '../components/UiIcon';
import { WinCloseIcon } from '../components/Window';
import { FROM_PHONE, PHONE_STEPS, asJpeg, jpeg } from '../materials/smaller';
import './camera.css';

// The camera that takes pictures of a page for Import a task: on a phone beside a computer (pages/CameraPage) and on a
// phone on its own (materials/MaterialImport). What you see in it is what is taken. Every picture is made smaller here,
// before it goes anywhere. A phone without a camera, or one that won't open it, chooses a picture instead.

type State = 'ask' | 'opening' | 'on' | 'refused' | 'none' | 'busy';
export type CameraNote = { kind: 'busy' | 'good' | 'bad'; text: string; act?: { label: string; run: () => void } };

const WHY: Record<'refused' | 'none' | 'busy', [string, string]> = {
  refused: ['We couldn’t open the camera', 'This browser doesn’t let ELT Suite use the camera. Allow the camera in the browser’s settings, then try again. Or choose a picture you already have.'],
  none: ['We couldn’t find a camera', 'This device doesn’t have a camera we can use. Choose a picture instead.'],
  busy: ['We couldn’t open the camera', 'Another app may be using the camera. Close that app, then try again. Or choose a picture you already have.'],
};

/** True when the browser will open the camera without asking first. */
export const mayOpenCamera = async () => {
  try { return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state === 'granted'; } catch { return false; }
};

export function PictureCamera({ lesson, auto, left, shots, note, doneOff, onPicture, onDone, onClose }: {
  /** The lesson's name, under “Import a task”. */
  lesson: string;
  /** Open the camera at once: it was asked for with a press. Otherwise there is a button for it. */
  auto: boolean;
  /** How many more pictures fit. */
  left: number;
  shots: string[];
  note?: CameraNote | null;
  doneOff?: boolean;
  onPicture: (picture: string) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const [state, setState] = useState<State>(auto ? 'opening' : 'ask');
  const [flash, setFlash] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), here = useRef(true), file = useRef<HTMLInputElement>(null), root = useRef<HTMLDivElement>(null);
  useBackCloses(true, onClose);

  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  const open = useCallback(async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) return setState('none');
    setState('opening');
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      if (!here.current) return got.getTracks().forEach((t) => t.stop());
      stop();
      stream.current = got;
      const v = video.current!;
      v.srcObject = got;
      await v.play();
      if (here.current) setState('on');
    } catch (e) {
      stop();
      if (!here.current) return;
      const name = (e as Error)?.name;
      setState(['NotFoundError', 'OverconstrainedError'].includes(name) ? 'none' : ['NotReadableError', 'AbortError'].includes(name) ? 'busy' : 'refused');
    }
  }, [stop]);
  useEffect(() => {
    here.current = true;
    if (auto) void open();
    return () => { here.current = false; stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // What is read out and where Tab starts, without a ring on the picture.
  useEffect(() => { if (state === 'ask' || state === 'on') root.current?.focus({ preventScroll: true }); }, [state]);
  // Some phones turn the camera off while another app is in front.
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && stream.current?.getTracks().some((t) => t.readyState === 'ended')) void open(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [open]);

  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(''), 6000);
    return () => window.clearTimeout(t);
  }, [error]);

  const take = () => {
    const v = video.current;
    if (state !== 'on' || !v?.videoWidth || left < 1) return;
    // The video fills its place, so some of it is out of view: only what is seen is taken.
    const box = v.getBoundingClientRect(), k = Math.min(v.videoWidth / box.width, v.videoHeight / box.height), w = box.width * k, h = box.height * k;
    setError('');
    try {
      const picture = asJpeg(v, { x: (v.videoWidth - w) / 2, y: (v.videoHeight - h) / 2, w, h }, PHONE_STEPS, FROM_PHONE);
      setFlash((n) => n + 1);
      buzz('done');
      onPicture(picture);
    } catch { setError('We couldn’t take that picture. Try again.'); }
  };
  const choose = async (list: File[]) => {
    if (!list.length) return;
    setReading(true);
    setError(list.length > left ? `There’s room for ${left === 1 ? 'one more picture' : `${left} more pictures`}, so we added only the first ${left === 1 ? 'one' : left}.` : '');
    for (const f of list.slice(0, left)) {
      try { const picture = await jpeg(f, PHONE_STEPS, FROM_PHONE); if (here.current) onPicture(picture); }
      catch { if (here.current) setError('We couldn’t read that picture. Choose a JPG or PNG picture.'); }
    }
    if (here.current) setReading(false);
    if (file.current) file.current.value = '';
  };

  const shut = state !== 'on' && state !== 'opening', why = state === 'refused' || state === 'none' || state === 'busy' ? WHY[state] : null;
  const full = left < 1, said: CameraNote | null = error ? { kind: 'bad', text: error } : reading ? { kind: 'busy', text: 'Getting the picture ready…' } : note ?? null;
  return createPortal(
    <div ref={root} tabIndex={-1} className="cam" role="dialog" aria-modal="true" aria-label="Take a picture of the page">
      <CameraHead lesson={lesson} onClose={onClose} />
      <div className="cam-view">
        <video ref={video} playsInline muted aria-label="What the camera sees" hidden={shut} />
        {flash > 0 && <span key={flash} className="cam-flash" aria-hidden="true" />}
        {shut && (
          <div className="cam-words">
            <span className="cam-ic"><UiIcon name="camera" size={26} /></span>
            <h1>{why ? why[0] : 'Take a picture of the page'}</h1>
            <p>{why ? why[1] : 'Your phone may ask if ELT Suite can use the camera. Choose Allow.'}</p>
            <div className="cam-acts">
              {why
                ? <><button type="button" className="cam-btn is-main" disabled={full || reading} onClick={() => file.current?.click()}>Choose a picture</button>{state !== 'none' && <button type="button" className="cam-btn" onClick={() => void open()}>Try again</button>}</>
                : <button type="button" className="cam-btn is-main" onClick={() => void open()}>Open the camera</button>}
            </div>
          </div>
        )}
        <div className="cam-say" role="status">
          {said ? (
            <span className={'cam-note is-' + said.kind}>
              {said.kind === 'good' && <UiIcon name="check" size={20} />}
              {said.kind === 'busy' && <span className="cam-spin" aria-hidden="true" />}
              <span>{said.text}</span>
              {said.kind === 'bad' && said === note && said.act && <button type="button" onClick={said.act.run}>{said.act.label}</button>}
            </span>
          ) : full ? <span className="cam-hint">You can’t add more pictures. Choose Done.</span>
            : state === 'opening' ? <span className="cam-hint">Opening the camera…</span>
            : state === 'on' ? <span className="cam-hint">Fit the whole page in the picture</span> : null}
        </div>
      </div>
      <div className="cam-foot">
        <span className="cam-left">
          {shots.length > 0
            ? <span className="cam-last" role="img" aria-label={shots.length === 1 ? '1 picture taken' : `${shots.length} pictures taken`}><img src={shots.at(-1)} alt="" /><b aria-hidden="true">{shots.length}</b></span>
            : !why && <button type="button" className="cam-text" disabled={full || reading} onClick={() => file.current?.click()}>Photos</button>}
        </span>
        <button type="button" className="cam-take" aria-label="Take the picture" disabled={state !== 'on' || full} onClick={take} />
        <button type="button" className="cam-text cam-done" disabled={!shots.length || doneOff || reading} onClick={onDone}>Done</button>
      </div>
      <input ref={file} hidden type="file" accept="image/*" multiple aria-label="Choose a picture" onChange={(e) => void choose(Array.from(e.target.files ?? []))} />
    </div>, document.body);
}

function CameraHead({ lesson, onClose }: { lesson?: string; onClose?: () => void }) {
  return (
    <header className="cam-head">
      <span><strong>Import a task</strong>{lesson && <small>{lesson}</small>}</span>
      {onClose && <button type="button" className="cam-x" aria-label="Close the camera" onClick={onClose}><WinCloseIcon /></button>}
    </header>
  );
}

/** The same dark page with words in place of the camera: opening, finished, or a code that no longer works. */
export function CameraWords({ lesson, icon, title, children, acts, busy }: { lesson?: string; icon?: string; title?: string; children?: ReactNode; acts?: ReactNode; busy?: boolean }) {
  return (
    <main className="cam">
      <CameraHead lesson={lesson} />
      <div className="cam-view">
        {busy ? <p className="cam-wait" role="status">One moment…</p> : (
          <div className="cam-words" role="status">
            {icon && <span className="cam-ic"><UiIcon name={icon} size={26} /></span>}
            <h1>{title}</h1>
            <p>{children}</p>
            {acts && <div className="cam-acts">{acts}</div>}
          </div>
        )}
      </div>
    </main>
  );
}
