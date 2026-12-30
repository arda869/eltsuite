import { PhoneSheet, SheetRow, usePhone } from '../../components/phone';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppSetupDialog } from '../../components/AppSetup';
import { NSelect } from '../../components/Select';
import { TopBar } from '../../components/TopBar';
import { UiIcon } from '../../components/UiIcon';
import { AFTER, chime, saveMsgPrefs, setSounds, soundsOn, useMsgPrefs } from '../../lib/chat';
import { useLeaving } from '../../lib/leaving';
import { useDismiss } from '../../lib/useDismiss';

const RECEIPTS = { on: 'Others see when you’ve read their messages, and you see when they’ve read yours', off: 'Off: nobody sees when you’ve read their messages, and you don’t see when they’ve read yours' };
// Sounds, and (for teachers) an email when messages wait unread.
export function MsgSettings({ uid }: { uid: string }) {
  const [open, setOpen] = useState(false);
  const [sounds, setS] = useState(soundsOn());
  const [appOpen, setAppOpen] = useState(false);
  const prefs = useMsgPrefs(uid || undefined);
  const phone = usePhone(), ref = useDismiss<HTMLSpanElement>(open && !phone, () => setOpen(false)), menu = useRef<HTMLSpanElement>(null);
  useLeaving(menu, open);
  const wait = <NSelect aria-label="How long to wait before sending" value={prefs.after} onChange={(e) => saveMsgPrefs(uid, { after: Number(e.target.value) })}>{AFTER.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</NSelect>;
  return (
    <span className="msg-set" ref={ref}>
      {appOpen && <AppSetupDialog onClose={() => setAppOpen(false)} />}
      <button type="button" className="cd-icon" aria-label="Message settings" data-tip="Sounds, read receipts and email" aria-haspopup={phone ? 'dialog' : undefined} onClick={() => setOpen((o) => !o)}>
        <UiIcon name="bell" size={15} />
      </button>
      {open && phone && (
        <PhoneSheet title="Message settings" onClose={() => setOpen(false)}>
          <SheetRow icon="beep" label="Sounds" hint="A soft sound for new messages" checked={sounds} onClick={() => (setSounds(!sounds), setS(!sounds), !sounds && chime('in'))} />
          {uid && <>
            <SheetRow icon="check" label="Read receipts" hint={prefs.receipts !== false ? RECEIPTS.on : RECEIPTS.off} checked={prefs.receipts !== false} onClick={() => saveMsgPrefs(uid, { receipts: prefs.receipts === false })} />
            <SheetRow icon="mail" label="Email me about unread messages" hint="A short summary" checked={!!prefs.email} onClick={() => saveMsgPrefs(uid, { email: !prefs.email, after: prefs.after })} />
            {prefs.email && <label className="field msg-after">How long to wait before sending{wait}</label>}
          </>}
          <SheetRow icon="bell" label="Notifications on this device…" onClick={() => (setAppOpen(true), setOpen(false))} />
        </PhoneSheet>
      )}
      {open && !phone && (
        <span ref={menu} className="menu msg-set-menu" role="menu">
          <label className="switch-row">
            <span>
              Sounds
              <span className="hint">Play a soft sound for new messages</span>
            </span>
            <input type="checkbox" checked={sounds} onChange={(e) => (setSounds(e.target.checked), setS(e.target.checked), e.target.checked && chime('in'))} />
          </label>
          <button type="button" className="btn link small msg-push-link" onClick={() => (setAppOpen(true), setOpen(false))}>
            Notifications on this device…
          </button>
          {uid && (
            <>
              <label className="switch-row">
                <span>
                  Read receipts
                  <span className="hint">{prefs.receipts !== false ? RECEIPTS.on : RECEIPTS.off}</span>
                </span>
                <input type="checkbox" checked={prefs.receipts !== false} onChange={(e) => saveMsgPrefs(uid, { receipts: e.target.checked })} />
              </label>
              <label className="switch-row">
                <span>
                  Email me about unread messages
                  <span className="hint">A short summary of unread messages</span>
                </span>
                <input type="checkbox" checked={prefs.email} onChange={(e) => saveMsgPrefs(uid, { email: e.target.checked, after: prefs.after })} />
              </label>
              {prefs.email && (
                <label className="field msg-after">
                  How long to wait before sending
                  {wait}
                </label>
              )}
            </>
          )}
        </span>
      )}
    </span>
  );
}

export function PrivateMessages() {
  return (
    <div className="shell">
      <TopBar />
      <div className="msg-empty msg-private">
        <UiIcon name="lock" size={30} />
        <strong>Messages are private</strong>
        <span className="hint">Learners’ messages are only for the people in each chat. You can’t read them by viewing as a learner, and teachers can’t read them either. When someone reports a message, the admins see a copy of that message and the two before it.</span>
        <Link className="btn" to="/">
          Back
        </Link>
      </div>
    </div>
  );
}
