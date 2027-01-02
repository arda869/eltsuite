import { saidOr } from '../../lib/saidOr';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { ask } from '../../lib/ask';
import { askToken, forgetToken, googleClientId, ourEvents, prepareGoogle, removeAll, saveGcalSetting, setGoogleClientIdLocal, useGcalSetting } from '../../lib/gcal';
import { cleanUrl, microsoftClientId, prepareMicrosoft, saveVideoPrefs, setMicrosoftClientIdLocal, useVideoPrefs, VIDEO_KINDS, warmTeams, type VideoKind } from '../../lib/meetings';
import { Select } from '../../components/Select';
import { usePublicHolidays } from '../../lib/publicHolidays';
import { PublicCountry } from './PublicCountry';

// Settings, Calendar: the switch for Google Calendar, and (for the owner) the app's Client ID.
type RowT = ComponentType<{ title: string; hint?: string; children: ReactNode }>;
type ToggleT = ComponentType<{ on: boolean; onChange: (v: boolean) => void; label: string }>;

export function CalendarSettings({ uid, owner, Row, Toggle }: { uid: string; owner: boolean; Row: RowT; Toggle: ToggleT }) {
  const g = useGcalSetting(uid);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // Ready before the click, so Google's window may open straight from it.
  useEffect(() => void prepareGoogle().then(setReady, () => setReady(false)), []);
  const turnOn = async () => {
    setNote('');
    if (!ready) return setNote('Google Calendar isn’t set up for ELT Suite yet.');
    setBusy(true);
    try {
      await askToken({ consent: true });
      const { calendar } = await ourEvents().catch(() => ({ calendar: '' }));
      await saveGcalSetting(uid, { on: true, epoch: Date.now(), ...(calendar.includes('@') ? { email: calendar } : {}) });
      setNote('Done. Google Calendar is updated whenever you have ELT Suite open.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'We couldn’t connect Google Calendar. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    setNote('');
    const out = await ask('Also remove your ELT Suite classes and meetings from your Google Calendar?', { ok: 'Remove from Google Calendar', cancel: 'Leave them there', title: 'Stop adding to Google Calendar' });
    setBusy(true);
    try {
      if (out) {
        await askToken({ hint: g?.email });
        const n = await removeAll();
        setNote(n ? `Removed ${n} from your Google Calendar.` : '');
      }
      await saveGcalSetting(uid, { on: false });
      forgetToken();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'We couldn’t reach Google Calendar.');
      await saveGcalSetting(uid, { on: false }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Row title="Add my classes and meetings to Google Calendar" hint={g?.on && g.email ? `On, in ${g.email}. Changes go to Google while ELT Suite is open.` : 'See your classes and meetings in Google Calendar, with their video links.'}>
        <Toggle label="Add my classes and meetings to Google Calendar" on={!!g?.on} onChange={(v) => !busy && void (v ? turnOn() : turnOff())} />
      </Row>
      {note && (
        <p className="hint" role="status" style={{ margin: 0, padding: '0 18px 12px' }}>
          {note}
        </p>
      )}
      <VideoRows uid={uid} Row={Row} googleOn={!!g?.on} />
      <PublicRows uid={uid} Row={Row} Toggle={Toggle} />
      {owner && <ClientIdRow Row={Row} doc_="google" label="Google Client ID (owner only)" hint="From Google Cloud, project lesson-lit. It’s public and safe here. Never paste the client secret anywhere." pattern={/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/} placeholder="1234-abc.apps.googleusercontent.com" read={googleClientId} onSaved={(id) => (setGoogleClientIdLocal(id), void prepareGoogle().then(setReady, () => setReady(false)))} />}
      {owner && <ClientIdRow Row={Row} doc_="microsoft" label="Microsoft Client ID (owner only)" hint="The Application (client) ID from Microsoft Entra, for Teams meetings. Public too; never paste a client secret." pattern={/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i} placeholder="00000000-0000-0000-0000-000000000000" read={microsoftClientId} onSaved={(id) => (setMicrosoftClientIdLocal(id), void prepareMicrosoft())} />}
    </>
  );
}

// Which video tool new online sessions use, and the teacher's own Zoom or meeting link.
function VideoRows({ uid, Row, googleOn }: { uid: string; Row: RowT; googleOn: boolean }) {
  const p = useVideoPrefs(uid);
  const kind = p.kind ?? 'eltsuite';
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => setUrl(kind === 'zoom' ? p.zoom ?? '' : kind === 'link' ? p.link ?? '' : ''), [kind, p.zoom, p.link]);
  useEffect(() => void (kind === 'teams' && prepareMicrosoft()), [kind]);
  const hint: Record<VideoKind, string> = {
    eltsuite: 'Classes use their own video room. Meetings get one when they start.',
    meet: googleOn ? 'Each new session gets a Google Meet link from your Google Calendar.' : 'To make Google Meet links, turn on the Google Calendar switch above too.',
    teams: 'Each new session gets a Teams meeting. It needs a work or school Microsoft account.',
    zoom: 'Every new session uses your Zoom link below.',
    link: 'Every new session uses the link below.',
  };
  return (
    <>
      <Row title="Video for new online sessions" hint={hint[kind]}>
        <Select label="Video for new online sessions" value={kind} options={VIDEO_KINDS.map((v) => ({ v: v.k, label: v.label }))} onChange={(k) => void saveVideoPrefs(uid, { ...p, kind: k })} />
      </Row>
      {(kind === 'zoom' || kind === 'link') && (
        <Row title={kind === 'zoom' ? 'Your Zoom link' : 'Your meeting link'} hint={kind === 'zoom' ? 'Your personal meeting room link, from the Zoom app (Meetings, Personal Room).' : 'Use a link that always opens your meeting room.'}>
          <span className="set-email">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-label={kind === 'zoom' ? 'Your Zoom link' : 'Your meeting link'} inputMode="url" spellCheck={false} />
            <button type="button" className="btn small-btn" disabled={!cleanUrl(url) || cleanUrl(url) === (kind === 'zoom' ? p.zoom : p.link)} onClick={() => void saveVideoPrefs(uid, { ...p, [kind]: cleanUrl(url) })}>
              Save
            </button>
          </span>
        </Row>
      )}
      {kind === 'teams' && (
        <Row title="Microsoft Teams" hint={msg || 'Sign in once to check that your account can make Teams meetings.'}>
          <button type="button" className="btn small-btn" onClick={() => warmTeams().then(() => setMsg('Signed in. New sessions get a Teams meeting.'), (e: Error) => setMsg(saidOr(e)))}>
            Sign in to Microsoft
          </button>
        </Row>
      )}
    </>
  );
}

// The country whose public holidays Calendar offers, and whether their names are on its days.
function PublicRows({ uid, Row, Toggle }: { uid: string; Row: RowT; Toggle: ToggleT }) {
  const p = usePublicHolidays(uid);
  if (!p.ready) return null;
  return (
    <>
      <Row title="Your country" hint="For the public holidays in Calendar.">
        <PublicCountry country={p.country} region={p.region} onChange={(country, region) => void p.save({ country, region })} />
      </Row>
      <Row title="Show public holidays in Calendar" hint="Their names are on their days. Your lessons stay on until you add a day without lessons.">
        <Toggle label="Show public holidays in Calendar" on={p.show} onChange={(show) => void p.save({ show })} />
      </Row>
    </>
  );
}

function ClientIdRow({ Row, doc_, label, hint, pattern, placeholder, read, onSaved }: { Row: RowT; doc_: string; label: string; hint: string; pattern: RegExp; placeholder: string; read: () => Promise<string | null>; onSaved: (id: string) => void }) {
  const [v, setV] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => void read().then((id) => setV(id ?? '')), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = pattern.test(v.trim());
  return (
    <Row title={label} hint={hint}>
      <span className="set-email">
        <input value={v} onChange={(e) => (setV(e.target.value), setSaved(false))} placeholder={placeholder} aria-label={label} spellCheck={false} />
        <button
          type="button"
          className="btn small-btn"
          disabled={!ok}
          onClick={async () => {
            await setDoc(doc(db, 'admin', doc_), { clientId: v.trim() }, { merge: true });
            setSaved(true);
            onSaved(v.trim());
          }}
        >
          {saved ? 'Saved' : 'Save'}
        </button>
      </span>
    </Row>
  );
}
