import '../media/session-window.css';
import { copyText } from '../lib/copyText';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { openMore, type MenuItem } from '../components/ContextMenu';
import { PhoneSheet, usePhone } from '../components/phone';
import { onPhone } from '../lib/useMedia';
import { placeOf } from '../lib/openFile';
import { stepUp } from '../lib/phoneWay';
import { recordingEditorUrl } from '../lib/recordingScript';
import { useScreenOn } from '../lib/screenOn';
import { openMixer } from '../lib/soundJobs';
import { PhoneMediaBar } from '../media/phone/ListenView';
import { keepVoices } from '../media/phone/takes';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { Loader } from '../components/Loader';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { EditorMark, EditorTool } from '../media/EditorBar';
import '../media/recording-start.css';
import { connectAudio, DEFAULT_STUDIO_MINUTES, endSession, joinSession, LIVE_RATE, loadTake, saveLive, sessionLink, setSession, uploadTake, watchLive, watchPeers, watchSession, watchStudioLimit, watchTakes, type Live, type Peer, type Session, type Take } from '../lib/studio';
import { decodeSound } from '../lib/sound';
import { useLeaveGuard } from '../lib/leaveGuard';
import { newId } from '../lib/tasks';
import { useUnloadWarning } from '../media/unsavedWork';
import { KeptTakes, useKeptTakes, type KeptTake } from '../media/keptTakes';
import { NSelect } from '../components/Select';
import { SoundEditor, type SoundSource } from '../media/SoundEditor';
import { chatError, openChat, sendMsg, setQuiet, type Chat, type Person } from '../lib/chat';
import { createSession } from '../lib/studio';
import { useDirectory } from '../lib/directory';
import { Avatar, PeoplePicker, showToast, Window, type PersonOption } from '../components/Window';

const ChatView = lazy(() => import('./MessagesPage').then((m) => ({ default: m.ChatView })));

// The recording studio: a video call with the colleagues invited, each on their own device. The
// host records; everyone records their own voice at full quality and sees every track grow live.
// When it stops, everyone can open all the tracks in the Recording editor and save their own copy.
// The session has its own group chat. A recording stops at the limit a super admin sets.

const levelOf = (an: AnalyserNode, buf: Float32Array) => {
  an.getFloatTimeDomainData(buf);
  let pk = 0;
  for (const v of buf) pk = Math.max(pk, Math.abs(v));
  return pk;
};

export function StudioSession() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const me = useMemo(() => (user ? { uid: user.uid, name: user.displayName || user.email?.split('@')[0] || 'Teacher' } : null), [user]);
  const [s, setS] = useState<Session | null | undefined>(undefined);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [takes, setTakes] = useState<Take[]>([]);
  const [live, setLive] = useState<Live[]>([]);
  const [limitMin, setLimitMin] = useState(DEFAULT_STUDIO_MINUTES);
  const [mic, setMic] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState('');
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState('');
  const phone = usePhone(), here0 = useLocation();
  const [chatOpen, setChatOpen] = useState(() => !onPhone());
  const offset = useRef(0);
  const [remote, setRemote] = useState<Record<string, MediaStream>>({});
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<SoundSource | null>(null);
  const [saved, setSaved] = useState(false);
  const [making, setMaking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const host = !!s && !!me && s.host === me.uid;

  useEffect(() => watchSession(id, setS), [id]);
  useEffect(() => watchPeers(id, setPeers), [id]);
  useEffect(() => watchTakes(id, setTakes), [id]);
  useEffect(() => watchLive(id, setLive), [id]);
  useEffect(() => watchStudioLimit(setLimitMin), []);

  // The microphone (echo cancelling helps if someone has no headphones). `askMic` counts the times it is asked for.
  const [askMic, setAskMic] = useState(0);
  useEffect(() => {
    let alive = true;
    setMicError('');
    navigator.mediaDevices
      ?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 } })
      .then((st) => (alive ? setMic(st) : st.getTracks().forEach((t) => t.stop())))
      .catch((e: Error) => setMicError(e.name === 'NotAllowedError' ? 'Your microphone is blocked. Allow it in the address bar.' : 'We couldn’t find a microphone. Check that one is plugged in.'));
    return () => {
      alive = false;
    };
  }, [askMic]);
  useEffect(() => () => mic?.getTracks().forEach((t) => t.stop()), [mic]);
  useEffect(() => () => cam?.getTracks().forEach((t) => t.stop()), [cam]);

  // The phone took the microphone away (a call, or another app): what was said so far is still there to send.
  useEffect(() => {
    const t = mic?.getAudioTracks()[0];
    if (!t) return;
    const gone = () => setMicError(rec.current?.r ? 'Your microphone stopped. What you’ve said so far will still be sent.' : 'Your microphone stopped.');
    t.addEventListener('ended', gone);
    return () => t.removeEventListener('ended', gone);
  }, [mic]);
  useScreenOn(phone && !!mic);

  // Being here, and the shared clock.
  const micRef = useRef(false);
  micRef.current = !!mic;
  const camRef = useRef(false);
  camRef.current = !!cam;
  useEffect(() => {
    if (!me || !s) return;
    return joinSession(id, me, () => micRef.current, (ms) => (offset.current = ms), () => camRef.current);
  }, [id, me, !!s]); // eslint-disable-line react-hooks/exhaustive-deps

  // The call: hearing (and seeing) the others who are here.
  const here = peers.filter((p) => p.uid !== me?.uid && Date.now() - p.seen < 15000).map((p) => p.uid);
  const audio = useRef<ReturnType<typeof connectAudio> | null>(null);
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    if (!mic || !me) return;
    audio.current = connectAudio(id, me.uid, () => hereRef.current, mic, (uid, st) => setRemote((r) => {
      const n = { ...r };
      if (st) n[uid] = st;
      else delete n[uid];
      return n;
    }));
    audio.current.setVideo(cam?.getVideoTracks()[0] ?? null);
    return () => audio.current?.stop();
  }, [mic, me, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => audio.current?.sync(), [here.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleCam = async () => {
    setCamError('');
    if (cam) {
      cam.getTracks().forEach((t) => t.stop());
      setCam(null);
      audio.current?.setVideo(null);
      camRef.current = false;
    } else {
      try {
        const st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } } });
        setCam(st);
        camRef.current = true;
        audio.current?.setVideo(st.getVideoTracks()[0] ?? null);
      } catch (e) {
        setCamError((e as Error).name === 'NotAllowedError' ? 'The camera is blocked. Allow it in the address bar.' : 'We couldn’t find a camera.');
      }
    }
    window.dispatchEvent(new Event('studio-video'));
  };

  // Levels: mine and theirs, so everyone sees who is speaking.
  const myAn = useRef<AnalyserNode | null>(null);
  useEffect(() => {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const ans: [string, AnalyserNode][] = [];
    if (mic && me) {
      const an = ctx.createAnalyser();
      ctx.createMediaStreamSource(mic).connect(an);
      ans.push([me.uid, an]);
      myAn.current = an;
    }
    for (const [uid, st] of Object.entries(remote)) {
      if (!st.getAudioTracks().length) continue;
      const an = ctx.createAnalyser();
      ctx.createMediaStreamSource(st).connect(an);
      ans.push([uid, an]);
    }
    const buf = new Float32Array(1024);
    const t = window.setInterval(() => setLevels(Object.fromEntries(ans.map(([u, an]) => [u, levelOf(an, buf)]))), 80);
    return () => (window.clearInterval(t), (myAn.current = null), void ctx.close());
  }, [mic, remote, me]);

  // ------------------------------------------------------------ recording a round
  const rec = useRef<{ r: MediaRecorder; chunks: Blob[]; start: number; round: number } | null>(null);
  const [count, setCount] = useState(0);
  // The round my own microphone is recording, from the moment it really is.
  const [begun, setBegun] = useState(0);
  // My voice, from the moment it stops until it is in the session.
  const voices = useKeptTakes(me?.uid, 'together:' + id);
  const [sending, setSending] = useState('');
  const sendTake = async (t: KeptTake) => {
    if (!me) return;
    setSending(t.id);
    setStatus('Sending your track…');
    try {
      await uploadTake(id, me, t.round ?? 0, t.blob, t.start ?? 0, t.duration ?? 0, (p) => setStatus(`Sending your track… ${Math.round(p * 100)}%`));
      await voices.drop(t);
      setStatus('');
    } catch {
      setStatus('We couldn’t send your track.');
    }
    setSending('');
  };
  const round = s?.round ?? 0;
  const recording = s?.state === 'recording';
  const limitMs = limitMin * 60000;
  const elapsed = recording && s?.startAt ? Math.max(0, now + offset.current - s.startAt) : 0;
  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [recording]);
  // The time limit: the recording stops itself (anyone's device may stop it, in case the host left).
  useEffect(() => {
    if (recording && elapsed > limitMs + (host ? 0 : 3000)) {
      void setSession(id, { state: 'stopped' });
      setStatus(`The recording stopped at the ${limitMin}-minute limit.`);
    }
  }, [recording, elapsed > limitMs + (host ? 0 : 3000)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Quiet while recording: messages arrive without sounds or notifications on this person's devices.
  useEffect(() => {
    if (!me) return;
    if (recording && s?.startAt) void setQuiet(me.uid, s.startAt - offset.current + limitMs + 15000);
    else void setQuiet(me.uid, 0);
  }, [recording, s?.startAt, limitMs, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void setQuiet(me?.uid, 0), [me?.uid]);
  // My level, ten times a second, for everyone's live view of the tracks.
  useEffect(() => {
    if (!recording || !s?.startAt || !me || count > 0 || Date.now() + offset.current < s.startAt) return; // not in the count: nobody is recorded yet
    const peaks: number[] = [];
    const buf = new Float32Array(1024);
    const startAt = s.startAt;
    const rd = s.round;
    const sample = window.setInterval(() => { const an = myAn.current; peaks.push(an ? Math.min(255, Math.round(levelOf(an, buf) * 255 * 1.6)) : 0); }, 1000 / LIVE_RATE);
    const send = window.setInterval(() => void saveLive(id, me, rd, startAt, peaks.slice(-LIVE_RATE * 60 * 180)), 1000);
    return () => { window.clearInterval(sample); window.clearInterval(send); void saveLive(id, me, rd, startAt, peaks); };
  }, [recording, s?.round, s?.startAt, me, count > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!s || !mic || !me) return;
    if (s.state === 'recording' && s.startAt && rec.current?.round !== s.round) {
      const localStart = s.startAt - offset.current;
      const begin = () => {
        setCount(0);
        const rd = s.round;
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
        const chunks: Blob[] = [];
        let r: MediaRecorder;
        try {
          r = new MediaRecorder(mic, type ? { mimeType: type, audioBitsPerSecond: 128000 } : undefined);
          r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
          r.onstart = () => setBegun(rd);
          r.start(500);
        } catch (e) {
          console.error(e);
          rec.current = null;
          setMic(null);
          setMicError('We couldn’t start your microphone. Check that it’s plugged in and try again.');
          return;
        }
        rec.current = { r, chunks, start: Date.now() + offset.current, round: rd };
      };
      const wait = localStart - Date.now();
      if (wait <= 0) begin();
      else {
        const waiting = { r: null as unknown as MediaRecorder, chunks: [], start: 0, round: s.round };
        rec.current = waiting;
        const tick = window.setInterval(() => setCount(Math.max(0, Math.ceil((localStart - Date.now()) / 1000))), 100);
        const t = window.setTimeout(() => (window.clearInterval(tick), begin()), wait);
        // Stopped, or the microphone changed, before it began: no number is left on the screen.
        return () => { window.clearTimeout(t); window.clearInterval(tick); setCount(0); if (rec.current === waiting) rec.current = null; };
      }
    }
    if (s.state === 'stopped' && rec.current && rec.current.round === s.round && rec.current.r) {
      const { r, chunks, start, round: rd } = rec.current;
      rec.current = { ...rec.current, r: null as unknown as MediaRecorder };
      const send = async () => {
        // Kept in this browser first, and sent from there.
        const take: KeptTake = { id: newId(), uid: me.uid, where: 'together:' + id, at: Date.now(), name: `${s.title || 'Recording session'}, your voice${rd > 1 ? ` ${rd}` : ''}`, blob: new Blob(chunks, { type: r.mimeType || 'audio/webm' }), round: rd, start, duration: (Date.now() + offset.current - start) / 1000 };
        setSending(take.id);
        await voices.keep(take);
        await sendTake(take);
      };
      // One whose microphone was taken away has stopped already.
      if (r.state === 'inactive') void send();
      else { r.onstop = () => void send(); r.stop(); }
    }
  }, [s?.state, s?.round, s?.startAt, mic, me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Left over from before a reload: sent now, unless it had arrived after all.
  const sentOld = useRef(false);
  const ended = !!s?.ended;
  useEffect(() => {
    if (!s || ended || !me || !voices.loaded || sentOld.current) return;
    sentOld.current = true;
    void (async () => { for (const t of voices.list) if (t.id !== sending) await sendTake(t); })();
  }, [!!s, ended, me, voices.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const startRound = async () => {
    if (takes.length && !(await ask('Record again? What you’ve recorded so far stays here until the session ends.', { ok: 'Record again', danger: false }))) return;
    setSaved(false);
    setPickRound(0);
    // Everyone starts at the same moment, three seconds from now on the shared clock.
    await setSession(id, { state: 'recording', round: round + 1, startAt: Date.now() + offset.current + 3200 });
    setStatus('');
  };
  const stopRound = () => setSession(id, { state: 'stopped' });
  const roundTakes = takes.filter((t) => t.round === round);
  // Every recording made here can still be opened: the last one, unless another is chosen.
  const [pickRound, setPickRound] = useState(0);
  const rounds = [...new Set(takes.map((t) => t.round))].sort((a, b) => a - b);
  const openRound = pickRound && rounds.includes(pickRound) ? pickRound : rounds.includes(round) ? round : rounds.at(-1) ?? round;
  const openTakes = takes.filter((t) => t.round === openRound);
  const savedAs = `elt-together|${id}|${openRound}`;
  useEffect(() => { try { if (sessionStorage.getItem(savedAs)) setSaved(true); } catch { /* fine */ } }, [savedAs]);
  // Whoever has no track in the recording that is open here.
  const absent = (s?.members ?? []).filter((u) => !openTakes.some((t) => t.uid === u));
  // Only the voices this round really has: someone who never recorded isn’t waited for.
  const expected = (s?.members ?? []).filter((u) => roundTakes.some((t) => t.uid === u) || live.some((l) => l.uid === u && l.round === round && l.peaks.length));
  // On a phone the tracks are a new recording in My Files, which opens there. The session stays, one step back.
  const openEditor = async () => {
    setStatus(phone ? 'Putting the tracks in My Files…' : 'Opening the tracks…');
    setMaking(true);
    try {
      const list = await Promise.all(openTakes.map(async (t) => ({ t, buffer: await decodeSound(await loadTake(id, t)) })));
      if (!list.length) return setStatus('No tracks yet.');
      const t0 = Math.min(...list.map((x) => x.t.start));
      if (phone && me) {
        const rate = list[0].buffer.sampleRate, mixer = openMixer(rate);
        try {
          const kept = await keepVoices(me.uid, list.map((x) => ({ name: x.t.name, buffer: x.buffer, at: (x.t.start - t0) / 1000 })), s?.title || 'Recording session', mixer, rate);
          try { sessionStorage.setItem(savedAs, '1'); } catch { /* fine */ }
          setSaved(true); setStatus('');
          mic?.getTracks().forEach((t) => t.stop());
          navigate(recordingEditorUrl('user:' + me.uid, kept.mediaId, kept.archiveId), { state: { from: placeOf(here0, 'the session'), quiet: true } });
        } finally { mixer.close(); }
        return;
      }
      const mine = list.find((x) => x.t.uid === me?.uid) ?? list[0];
      const rest = list.filter((x) => x !== mine);
      setEditing({ title: s?.title, buffer: mine.buffer, name: mine.t.name, at: (mine.t.start - t0) / 1000, extra: rest.map((x) => ({ name: x.t.name, buffer: x.buffer, at: (x.t.start - t0) / 1000 })) });
      setStatus('');
    } catch {
      setStatus('We couldn’t open the tracks. Try again.');
    } finally { setMaking(false); }
  };

  // The session's group chat: everyone invited. Made here for older sessions without one.
  const dir = useDirectory();
  useEffect(() => {
    if (!s || !host || s.chatId || !dir) return;
    const others = s.members.filter((u) => u !== me?.uid).map((u) => ({ key: u, name: s.names[u] ?? 'Colleague', role: 'teacher' as const }));
    void openChat(dir.me, others, s.title || 'Recording session').then((chatId) => setSession(id, { chatId })).catch(() => {});
  }, [s?.chatId, host, !!dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const [chat, setChat] = useState<Chat | null>(null);
  useEffect(() => {
    if (!s?.chatId) return;
    return onSnapshot(doc(db, 'chats', s.chatId), (d) => setChat(d.exists() ? ({ id: d.id, ...(d.data() as Omit<Chat, 'id'>) }) : null), () => setChat(null));
  }, [s?.chatId]);

  // Leaving: a voice being recorded goes, and one being sent waits in this browser.
  const recordingMine = recording && !!mic;
  useUnloadWarning(recordingMine || !!sending);
  const leave = async (go: () => void) => {
    if (recordingMine) { if (!(await ask('Leave while you’re recording? Your voice from this round will be lost. The others can carry on. You can’t undo this.', { ok: 'Leave the session', danger: true }))) return; }
    else if (sending && !(await ask('Leave while your voice is being sent? It’s saved in this browser. Open this session here again to send it.', { ok: 'Leave the session', danger: false }))) return;
    go();
  };
  useLeaveGuard(recordingMine || !!sending, (go) => void leave(go));

  if (s === undefined || !me) return <Loader label="Opening the session" />;
  if (s === null || (s.ended && !editing))
    return (
      <div className="studio">
        {phone ? <PhoneMediaBar title="Recording session" label="Media Editor" to="/media" /> : <header className="studio-bar">
          <EditorMark kind="audio" kindName="Record together" back={{ to: '/media', label: 'Back to Media Editor' }}><b className="ed-title">Recording session</b></EditorMark>
        </header>}
        <main className="dp-msg"><h1>We couldn’t find this session</h1><p>It may have ended, or you may not be invited to it.</p><Link className="btn primary" to="/media">Open Media Editor</Link>
          <KeptTakes list={voices.list} say={() => 'The session ended before we could send your voice. Download the recording to keep it.'} drop={(t) => void voices.drop(t)} /></main>
      </div>
    );
  if (editing)
    return (
      <div className="studio">
        <main className="studio-sound">
          <SoundEditor rec={'together:' + id} source={editing} classId={'user:' + me.uid} backLabel="Back to the session" onBack={() => setEditing(null)} onKept={() => setSaved(true)} onSaved={() => { setEditing(null); setSaved(true); }} />
        </main>
      </div>
    );

  const mmss = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const nameOf = (u: string) => s.names[u] ?? 'Colleague';
  const left = limitMs - elapsed;
  const lanes = s.members.map((u) => ({ u, l: live.find((x) => x.uid === u && x.round === round) }));
  const span = Math.max(LIVE_RATE * 30, ...lanes.map((x) => x.l?.peaks.length ?? 0), recording ? Math.ceil((elapsed / 1000) * LIVE_RATE) + LIVE_RATE * 5 : 0);
  const myLevel = levels[me.uid] ?? 0;
  const unsent = voices.list.some((t) => t.round === round);
  // Stopped in the count, with nothing recorded before: it is as it was before the first recording.
  const stopped = s.state === 'stopped' && round > 0 && !!(takes.length || expected.length || sending || unsent);
  const missing = expected.filter((u) => u !== me.uid && !roundTakes.some((t) => t.uid === u)).map(nameOf);
  // The host's own microphone comes first: until it records there is nothing to stop but the count. With no microphone
  // (it was unplugged, or the page was opened again) the others' recording can still be stopped.
  const toStart = recording && s.startAt ? Math.ceil((s.startAt - offset.current - Date.now()) / 1000) : 0, counting = count || Math.max(0, toStart);
  const starting = recording && !!mic && begun !== round, canStop = !starting || counting > 0;
  const lost = [...absent.filter((u) => u === me.uid).map(() => 'You'), ...absent.filter((u) => u !== me.uid).map(nameOf)];
  const whoIsLost = lost.length ? `${lost.length > 1 ? `${lost.slice(0, -1).join(', ')} and ${lost.at(-1)}` : lost[0]} ${lost.length > 1 || lost[0] === 'You' ? 'aren’t' : 'isn’t'} in this recording` : '';
  const isHere = (u: string) => u === me.uid || peers.some((p) => p.uid === u && Date.now() - p.seen < 15000);
  const end = async () => {
    if (!(await ask('End the session? The tracks here will be deleted for everyone who hasn’t saved a copy. You can’t undo this.', { ok: 'End the session', danger: true }))) return;
    await endSession(id);
    window.location.href = s.chatId ? `/people?c=${encodeURIComponent(s.chatId)}` : '/media';
  };
  const again = host && <button type="button" className="btn" onClick={() => void startRound()} disabled={!mic}>Record again</button>;
  const more: MenuItem[] = [
    { label: 'Copy link', icon: 'link', onClick: () => void copyText(sessionLink(id)).then(() => showToast('The link is copied. Send it to anyone invited.')) },
    ...(typeof navigator.share === 'function' ? [{ label: 'Share in another app…', icon: 'share', onClick: () => void navigator.share({ title: s.title || 'Recording session', url: sessionLink(id) }).catch(() => {}) } as MenuItem] : []),
    ...(host && !recording ? ['sep', { label: 'End the session', icon: 'close', danger: true, onClick: () => void end() }] as MenuItem[] : []),
  ];
  const chatNow = chat && dir ? <Suspense fallback={<Loader label="Opening the chat" />}><ChatView c={chat} me={dir.me} dir={dir} teacher onBack={() => setChatOpen(false)} /></Suspense> : <Loader label="Opening the chat" />;
  return (
    <div className={'rt' + (phone ? ' is-phone' : '')}>
      {phone ? <PhoneMediaBar title={s.title || 'Recording session'} label="Media Editor" onBack={() => void leave(() => { if (!stepUp('/media')) navigate('/media', { replace: true }); })} end={<button type="button" className="pm-more" aria-label="More" aria-haspopup="menu" onClick={(e) => openMore(e.currentTarget, more)}><UiIcon name="more" size={24} /></button>} />
      : <header className="sx-bar rt-bar">
        <EditorMark kind="audio" kindName="Record together" back={{ to: '/media', label: 'Back to Media Editor', onClick: (e) => {
          // Your voice is sent when the round stops, so leaving in the middle of one loses it.
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          void leave(() => navigate('/media'));
        } }}><b className="ed-title">{s.title || 'Recording session'}</b></EditorMark>
        <span className="sx-fill" />
        <span className="sx-tools"><EditorTool icon="link" label="Copy link" tip="Copy the link for anyone invited" onClick={() => void copyText(sessionLink(id)).then(() => showToast('The link is copied. Send it to anyone invited.'))} /></span>
      </header>}

      <div className="rt-body">
        <main className="rt-main">
          <section className={'rt-call n' + Math.min(4, s.members.length)} aria-label="The call">
            {s.members.map((u) => {
              const p = peers.find((x) => x.uid === u), mine = u === me.uid, on = isHere(u), st = mine ? cam : remote[u];
              const showVideo = mine ? !!cam : !!p?.video && !!st?.getVideoTracks().some((t) => t.readyState === 'live');
              const lv = levels[u] ?? 0;
              return (
                <div key={u} className={'rt-tile' + (on ? ' on' : '') + (lv > 0.06 ? ' speaking' : '')}>
                  {showVideo && st ? (
                    <video className={mine ? 'mirror' : ''} autoPlay playsInline muted ref={(el) => { if (el && el.srcObject !== st) el.srcObject = st; }} />
                  ) : (
                    <span className="rt-face" style={{ ['--lv' as string]: Math.min(1, lv * 6) }}><Avatar name={nameOf(u)} seed={u} size={112} /></span>
                  )}
                  <span className="rt-tag"><b>{nameOf(u)}{mine ? ' (you)' : ''}</b>{!on ? <span>Not here yet</span> : !mine && !remote[u] ? <span>Connecting…</span> : null}</span>
                </div>
              );
            })}
          </section>
          {Object.entries(remote).map(([u, st]) => (
            <audio key={u} autoPlay ref={(el) => el && el.srcObject !== st && (el.srcObject = st)} />
          ))}

          {(recording || stopped) && (
            <section className="rt-tracks" aria-label={`Round ${round}, live`}>
              {lanes.map(({ u, l }, i) => {
                const take = roundTakes.some((t) => t.uid === u), peaks = l?.peaks ?? [], rolling = peaks.length > 0 || (u === me.uid && begun === round);
                return (
                  <div key={u} className={'rt-lane c' + (i % 4)}>
                    <span className="rt-who"><b>{nameOf(u)}</b><span>{take ? 'Ready' : rolling ? (recording ? 'Recording' : 'Sending…') : recording ? 'Joining…' : 'Didn’t record'}</span></span>
                    <span className="rt-lane-area">
                      {peaks.length > 0 && (
                        <span className="rt-clip" style={{ width: `${(peaks.length / span) * 100}%` }}>
                          <svg viewBox={`0 0 ${peaks.length} 100`} preserveAspectRatio="none" aria-hidden="true">
                            <path d={'M0 50 ' + peaks.map((v, k) => `L${k} ${50 - Math.max(2, (v / 255) * 46)}`).join(' ') + ` L${peaks.length} 50 ` + peaks.map((_, k) => `L${peaks.length - 1 - k} ${50 + Math.max(2, (peaks[peaks.length - 1 - k] / 255) * 46)}`).join(' ') + ' Z'} />
                          </svg>
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </section>
          )}

          {!recording && <KeptTakes list={voices.list.filter((t) => t.id !== sending)} say={() => 'We couldn’t send your voice yet. It’s saved in this browser.'} again={sending ? undefined : (t) => void sendTake(t)} drop={(t) => void voices.drop(t)} />}
          <footer className="rt-foot">
            <div className="rt-say" role="status">
              {micError ? <><b role="alert">{micError}</b><button type="button" className="btn" onClick={() => setAskMic((n) => n + 1)}>Try again</button></>
                : counting > 0 ? <><b className="rt-time">{counting}</b><span>Everyone starts together</span></>
                : starting ? <><b>One moment…</b><span>Your microphone is starting.</span></>
                : recording ? <><b className="rt-time" role="timer" aria-live="off">{mmss(elapsed)}</b>{left < 60000 && <span>Stops by itself in {mmss(left)}</span>}</>
                  : saved ? <><b>It’s in My Files</b><span>Each voice has its own track. Everyone here can open them all.</span></>
                    : stopped ? <><b>{sending ? 'Sending your voice' : unsent ? 'Your voice isn’t sent yet' : missing.length ? `Waiting for ${missing.join(' and ')}…` : whoIsLost || 'Everyone’s track is ready'}</b>{status ? <span>{status}</span> : !sending && !unsent && !missing.length && whoIsLost && openTakes.length ? <span>{host ? 'Record again, or open the tracks you have.' : 'You can open the tracks you have.'}</span> : null}</>
                      : <><b>{host ? 'Press record when everyone is here' : `${nameOf(s.host)} starts the recording`}</b><span>{camError || status || 'Wear headphones, so each track has only one voice.'}</span></>}
            </div>
            <div className="rt-controls">
              <button type="button" className={'rt-round' + (cam ? ' on' : '')} aria-pressed={!!cam} aria-label="Camera" data-tip={cam ? 'Turn your camera off' : 'Turn your camera on'} onClick={() => void toggleCam()}><UiIcon name="video" size={22} /></button>
              {stopped ? (
                <span className="rt-next">
                  {again}
                  {rounds.length > 1 && <NSelect aria-label="Which recording to open" value={String(openRound)} onChange={(e) => { setPickRound(Number(e.target.value)); setSaved(false); }}>{rounds.map((r) => <option key={r} value={String(r)}>{`Recording ${r}`}</option>)}</NSelect>}
                  {saved ? host && <button type="button" className="btn primary" onClick={() => void end()}>End the session</button>
                    : <button type="button" className={'btn' + (missing.length ? '' : ' primary')} onClick={() => void openEditor()} disabled={!openTakes.length || making}>{missing.length && openRound === round ? `Open without ${missing.map((n) => n.split(' ')[0]).join(' and ')}` : 'Open the tracks'}</button>}
                </span>
              ) : host ? (
                <button type="button" className={'rs-rec rt-rec' + (recording ? ' on' : '')} disabled={recording ? !canStop : !mic} onClick={() => void (recording ? stopRound() : startRound())} aria-label={recording ? 'Stop recording' : 'Start recording'}><i /></button>
              ) : <span className="rt-mic" title="Your microphone"><UiIcon name="mic" size={18} /><span className="daw-meter"><span style={{ width: `${Math.min(100, myLevel * 160)}%` }} /></span></span>}
              {s.chatId && <button type="button" className={'rt-round' + (chatOpen ? ' on' : '')} aria-pressed={chatOpen} aria-label="Chat" data-tip={chatOpen ? 'Close the chat' : 'Open the chat'} onClick={() => setChatOpen((v) => !v)}><UiIcon name="message" size={22} /></button>}
            </div>
          </footer>
        </main>
        {chatOpen && !phone && s.chatId && (
          <aside className="rt-chat" aria-label="Session chat">
            <header><b>Chat</b><a className="sx-link" href={`/people?c=${encodeURIComponent(s.chatId)}`} target="_blank" rel="noopener">Open in People</a></header>
            <div className="rt-chat-body">{chatNow}</div>
          </aside>
        )}
        {chatOpen && phone && s.chatId && <PhoneSheet title="Chat" onClose={() => setChatOpen(false)} className="rt-chat rt-chat-phone"><div className="rt-chat-body">{chatNow}</div></PhoneSheet>}
      </div>
    </div>
  );
}

// Starting a session: pick colleagues; a chat is opened with them and the link is sent there.
export async function startSessionWith(me: Person, guests: Person[], title: string, inChat?: Chat, /** On a phone the session opens in this tab. */ go?: (to: string) => void) {
  const id = await createSession({ uid: me.key, name: me.name }, guests.map((g) => ({ uid: g.key, name: g.name })), title);
  const link = sessionLink(id);
  const chatId = inChat?.id ?? (await openChat(me, guests, title || 'Recording session'));
  await setSession(id, { chatId }).catch(() => {});
  const c = inChat ?? ({ id: chatId, ...((await getDoc(doc(db, 'chats', chatId))).data() as Omit<Chat, 'id'>) } as Chat);
  const text = `Join me in the recording studio${title ? `: ${title}` : ''}. Open the link, put on your headphones, and we’ll record together on a call.`;
  await sendMsg(c, me, {
    text: `${text} Join the recording`, // as the message reads: the list and Home show it
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: text + ' ' }, { type: 'text', text: 'Join the recording', marks: [{ type: 'link', attrs: { href: link } }] }] }] },
    blocks: 0,
    mentions: guests.map((g) => g.key),
  });
  if (!onPhone()) window.open(`/media/together/${id}`, '_blank');
  else if (go) go(`/media/together/${id}`);
  else window.location.assign(`/media/together/${id}`);
  return id;
}

// Choosing who records with you.
export function RecordTogether({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const dir = useDirectory();
  const [picked, setPicked] = useState<Person[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const colleagues = dir?.groups.find((g) => g.id === 'colleagues')?.people ?? [];
  const others = (dir?.groups ?? []).filter((g) => g.id !== 'colleagues').flatMap((g) => g.people.filter((p) => p.role === 'teacher'));
  const list = [...new Map([...colleagues, ...others].map((p) => [p.key, p])).values()];
  const go = async () => {
    if (!dir) return;
    setBusy(true);
    try {
      await startSessionWith(dir.me, picked, title.trim(), undefined, (to) => { onClose(); navigate(to); });
      if (!onPhone()) onClose();
    } catch (e) {
      console.error(e);
      setErr(chatError(e, 'We couldn’t start the session. Try again.'));
      setBusy(false);
    }
  };
  return (
    <Window title="Choose who records with you" label="Record together" size="md" steady className="ss-invite"
      onClose={onClose} closeDisabled={busy}
      sub="Record a dialogue or an interview together on a video call. Each of you records your own voice, and you can all open the tracks afterwards. Your colleagues will get the link in a chat."
      note={err ? <span className="error" role="alert">{err}</span> : picked.length ? `${picked.length} chosen · everyone needs headphones` : 'Everyone needs headphones.'}
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!picked.length || busy} onClick={() => void go()}>
          {busy ? 'Starting…' : 'Start and send the link'}
        </button>
      </>}>
      <label className="field">
        <span>What are you recording? · optional</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Unit 4 dialogue, at the hotel" />
      </label>
      <PeoplePicker
        label="Search colleagues"
        placeholder="Search colleagues…"
        autoFocus={!onPhone()}
        loading={!dir}
        options={list.map((p) => ({ key: p.key, name: p.name, sub: 'Teacher', kind: 'person' }) satisfies PersonOption)}
        picked={picked.map((p) => ({ key: p.key, name: p.name }))}
        onPick={(o) => { const p = list.find((x) => x.key === o.key); if (p) setPicked((x) => (x.some((y) => y.key === p.key) ? x : [...x, p])); }}
        onUnpick={(k) => setPicked((x) => x.filter((y) => y.key !== k))}
        empty="No colleagues yet. Invite one from People to record together."
      />
    </Window>
  );
}
