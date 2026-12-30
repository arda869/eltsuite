import { useEffect, useState } from 'react';
import { leaveCall, openCall, useOpenCall, type OpenCall } from '../lib/calls';
import { callMe, retryPreview, startPreview, stopPreview, toggleCam, toggleMic, useEngine } from '../lib/callEngine';
import { useDismiss } from '../lib/useDismiss';
import { usePhone } from '../lib/useMedia';
import { Avatar } from './avatars';
import { I, MoreMenu, Video } from './CallScreen';
import { UiIcon } from './UiIcon';
import type { JoinAsk, JoinHow } from './VideoCall';
import { Window } from './Window';

// Before joining: yourself on camera, with the call's own microphone, camera and More. What is set here is
// what the call starts with. One picture for a call's link (pages/CallPage) and a lesson's video (JoinVideo).

export type Preview = ReturnType<typeof usePreview>;
export function usePreview(call: OpenCall) {
  const s = useEngine();
  const [wants, setWants] = useState({ mic: !call.micOff, cam: call.kind === 'video' && !call.camOff });
  useEffect(() => (startPreview(call), stopPreview), [call.url]); // eslint-disable-line react-hooks/exhaustive-deps
  const mic = wants.mic && !s.micBlocked, cam = wants.cam && !s.camBlocked;
  return {
    s, call, mic, cam,
    toggle: (what: 'mic' | 'cam') => {
      const on = what === 'mic' ? mic : cam, now = what === 'mic' ? s.mic : s.cam;
      setWants((w) => ({ ...w, [what]: !on }));
      if (!on && (what === 'mic' ? s.micBlocked : s.camBlocked)) return void retryPreview(what);
      if (now === on) (what === 'mic' ? toggleMic : toggleCam)();
    },
    again: async () => {
      setWants((w) => ({ mic: w.mic, cam: call.kind === 'video' }));
      if (s.micBlocked) await retryPreview('mic', wants.mic);
      if (s.camBlocked) await retryPreview('cam');
    },
    start: { micOff: !mic, camOff: !cam },
  };
}

export function PreviewPicture({ p, name, go = 'Join' }: { p: Preview; name?: string; go?: string }) {
  const { s, call, mic, cam } = p, me = callMe(), track = s.tiles.find((t) => t.local)?.videoTrack;
  const [more, setMore] = useState(false), phone = usePhone();
  const moreRef = useDismiss<HTMLSpanElement>(more && !phone, () => setMore(false));
  const blocked = [s.camBlocked && 'camera', s.micBlocked && 'microphone'].filter(Boolean).join(' and ');
  return (
    <div className={'kp-look' + (blocked ? ' blocked' : '')}>
      <div className="kp-preview">
        {cam && track ? <Video track={track} mirror /> : (
          <span className="kp-initial">
            {name === undefined || name.trim() ? <Avatar k={me.avatar} name={name ?? me.name} size={blocked ? 56 : 96} /> : <UiIcon name="person" size={48} />}
            {call.kind === 'video' && <span className="kp-off" role="status">{s.camBlocked ? '' : cam ? 'One moment…' : 'Your camera is off'}</span>}
          </span>
        )}
        <span className="kp-toggles" role="toolbar" aria-label="Your microphone and camera">
          <button type="button" className={'ks-b' + (mic ? '' : ' off')} onClick={() => p.toggle('mic')} aria-label={mic ? 'Turn off your microphone' : 'Turn on your microphone'} data-tip={mic ? 'Microphone off' : 'Microphone on'}><I n={mic ? 'mic' : 'micOff'} /></button>
          {call.kind === 'video' && <button type="button" className={'ks-b' + (cam ? '' : ' off')} onClick={() => p.toggle('cam')} aria-label={cam ? 'Turn off your camera' : 'Turn on your camera'} data-tip={cam ? 'Camera off' : 'Camera on'}><I n={cam ? 'cam' : 'camOff'} /></button>}
          <span className="ks-moreanchor" ref={moreRef}>
            <button type="button" className={'ks-b' + (more ? ' on' : '')} onClick={() => setMore((m) => !m)} aria-haspopup="menu" aria-expanded={more} aria-label="More" data-tip="More"><I n="more" /></button>
            {more && <MoreMenu s={s} call={{ ...call, code: undefined }} close={() => setMore(false)} />}
          </span>
        </span>
      </div>
      {blocked && <Blocked what={blocked} go={go} onAgain={p.again} />}
      {!s.camBlocked && s.error && <p className="kp-say" role="status">{s.error}</p>}
    </div>
  );
}

function Blocked({ what, go, onAgain }: { what: string; go: string; onAgain: () => Promise<void> }) {
  const [trying, setTrying] = useState(false);
  return (
    <div className="kp-blocked" role="alert">
      <b>Your {what} {what.includes(' and ') ? 'are' : 'is'} blocked.</b> You can still {go.toLowerCase()}.
      <AllowSteps what={what} />
      <button type="button" className="btn small-btn" disabled={trying} onClick={() => { setTrying(true); void onAgain().finally(() => setTrying(false)); }}>{trying ? 'One moment…' : 'Try again'}</button>
    </div>
  );
}
/** How to let the browser use it: here, and in the lesson (rooms/LearnerCall). */
export const AllowSteps = ({ what }: { what: string }) => (
  <ol>
    {/* Safari on a phone keeps the setting in a different place. */}
    <li>{/iPhone|iPad/.test(navigator.userAgent) ? 'Tap the button on the left of the web address. Then tap Website Settings.' : 'Tap the lock next to the web address.'}</li>
    <li>Turn on the {what}.</li>
    <li>Come back here.</li>
  </ol>
);

/** Before a call: themselves first, then in. Closing it joins nothing. What the buttons say, and what else happens, comes with the ask. */
export function JoinVideo({ ask, onClose }: { ask: JoinAsk; onClose: () => void }) {
  const { call, quiet, title = 'Join the video', go = 'Join', without, done } = ask;
  const p = usePreview(call), other = useOpenCall();
  const end = (how: JoinHow) => {
    if (how === 'video') {
      if (other) leaveCall(); // one call at a time
      openCall({ ...call, ...p.start });
    }
    onClose();
    done?.(how);
  };
  return (
    <Window title={title} kicker={call.title} size="md" className="kp-window" onClose={() => end(null)} initial=".kp-go" outsideCloses={false}
      note={quiet && !p.mic ? 'Microphones are off now. You can turn yours on later.' : undefined}
      actions={<>
        {without && <button type="button" className="btn kp-without" onClick={() => end('plain')}>{without}</button>}
        <button type="button" className="btn primary kp-go" onClick={() => end('video')}>{go}</button>
      </>}>
      <PreviewPicture p={p} go={go} />
    </Window>
  );
}
