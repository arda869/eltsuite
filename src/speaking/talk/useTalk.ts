import { useEffect, useRef, useState } from 'react';
import { onDevice } from '../../devices/base/where';
import { saidOr } from '../../lib/saidOr';
import { speakingCall } from '../api';
import type { SpeakingConfig } from '../types';
import { heard, turnsOf, type Said } from './words';
import { Meter } from './voice';

// The conversation itself: the microphone, the voice of the partner, whose turn it is, and what was said. The service
// listens and answers by itself (functions/speaking/index.js); this follows its events and keeps the time.

/** Who is doing what now. yours: the learner's turn, nothing said yet. hearing: they are talking. thinking: the partner is about to answer. */
export type Phase = 'connecting' | 'yours' | 'hearing' | 'thinking' | 'speaking' | 'closing' | 'lost';
export type Status = 'ready' | 'connecting' | 'listening' | 'speaking' | 'wrapping-up' | 'feedback' | 'complete' | 'ended';
export const ACTIVE: Status[] = ['connecting', 'listening', 'speaking', 'wrapping-up'];

const WRAP = 20, LAST = 7, /** The server ends the call ten seconds after the time. */ OVER = 9.5, FINISH_SENTENCE = 3;
const clean = (roles: string) => roles.replace(/\s+/g, ' ').trim();
const say = (text: string) => ({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text }] } });
/** Listens on, but no longer answers: a learner's “Bye!” is still heard. */
const ONLY_LISTEN = { type: 'session.update', session: { type: 'realtime', audio: { input: { turn_detection: { type: 'semantic_vad', eagerness: 'high', create_response: false, interrupt_response: false } } } } };
const MIC = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };

const NOT_BEGUN = 'We couldn’t start the conversation. It isn’t your microphone. Try again in a minute.';
const micError = (e: Error, heardThem = false) => (e.name === 'NotAllowedError' ? 'Your microphone is blocked. Allow it in the address bar, then try again. Nothing is recorded yet.' : e.name === 'NotFoundError' ? 'We couldn’t find a microphone. Plug one in, then try again.' : e.name === 'NotReadableError' ? 'Another app is using your microphone. Close it, then try again.' : saidOr(e, heardThem ? NOT_BEGUN : 'We couldn’t use your microphone. Check it, then try again.'));

type How = { config: SpeakingConfig; base: Record<string, unknown>; preview: boolean; /** Sends the conversation for feedback. It has ended. */ onDone: (sessionId: string, turns: ReturnType<typeof turnsOf>) => Promise<void> };
export function useTalk({ config, base, preview, onDone }: How) {
  const [status, setStatusNow] = useState<Status>('ready'), [phase, setPhaseNow] = useState<Phase>('connecting'), [said, setSaid] = useState<Said[]>([]);
  const [error, setError] = useState(''), [remaining, setRemaining] = useState(config.seconds), [help, setHelp] = useState(false), [muted, setMuted] = useState(false), [focus, setFocus] = useState(''), [tapToHear, setTapToHear] = useState(false);
  /** Why it stopped before its time, for the end. */
  const [cut, setCut] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null), dc = useRef<RTCDataChannel | null>(null), stream = useRef<MediaStream | null>(null), audio = useRef<HTMLAudioElement>(null), voices = useRef({ theirs: new Meter(), mine: new Meter() });
  const sessionId = useRef(''), deadline = useRef(0), list = useRef<Said[]>([]), mounted = useRef(true), queue = useRef(Promise.resolve());
  const now = useRef({ status: 'ready' as Status, phase: 'connecting' as Phase, help: false, muted: false, running: false, wrapping: false, last: false, bye: false, closing: false, responding: false, talking: false, finishing: false, from: 0, n: 0, spoke: 0, since: 0 });
  const [spoke, setSpoke] = useState(0), [checking, setChecking] = useState<'' | 'asking' | 'on'>('');
  const checkTimer = useRef(0);
  const woken = useRef(false);
  const lostTimer = useRef(0), byeTimer = useRef(0);
  const setStatus = (s: Status) => { now.current.status = s; setStatusNow(s); }, setPhase = (p: Phase) => { now.current.phase = p; setPhaseNow(p); };
  const send = (event: unknown) => { if (dc.current?.readyState === 'open') dc.current.send(JSON.stringify(event)); };
  const at = () => Math.min(320, Math.max(0, (Date.now() - (deadline.current - config.seconds * 1000)) / 1000));

  const progress = () => {
    if (!sessionId.current) return;
    const payload = { ...base, action: 'progress', sessionId: sessionId.current, turns: turnsOf(list.current), status: now.current.status, help: now.current.help };
    queue.current = queue.current.then(async () => { await speakingCall(payload); }).catch(() => { if (mounted.current) setError('Your teacher can’t see the conversation right now. It’s still here.'); });
  };
  const change = (next: Said[]) => { list.current = next; setSaid(next); };
  const put = (id: string, role: Said['role'], patch: Partial<Said>) => {
    const was = list.current.find((s) => s.id === id);
    change(was ? list.current.map((s) => (s === was ? { ...s, ...patch } : s)) : [...list.current, { id, role, text: '', at: at(), open: true, ...patch }]);
  };
  const drop = (id: string) => change(list.current.filter((s) => s.id !== id));
  const lastOpen = (role: Said['role']) => list.current.filter((s) => s.role === role && s.open).at(-1);
  /** The partner's turn is over. When it was cut short, only what was heard was said. */
  const partnerDone = (cutShort: boolean) => {
    const n = now.current, s = lastOpen('partner'); n.responding = false;
    if (s) { const text = cutShort ? heard(s.text, n.from ? (performance.now() - n.from) / 1000 : 0) : s.text; if (text.trim()) put(s.id, 'partner', { text, open: false }); else drop(s.id); }
    n.from = 0; progress();
  };

  const mic = async (again = false) => {
    if (!again && stream.current?.getTracks().some((t) => t.readyState !== 'ended')) return stream.current;
    const s = await navigator.mediaDevices.getUserMedia(MIC);
    if (!mounted.current) { s.getTracks().forEach((t) => t.stop()); return s; }
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = s; voices.current.mine.listen(s);
    for (const t of s.getAudioTracks()) {
      t.enabled = !now.current.muted; t.onended = () => void swap();
      // A phone call or another app takes the microphone, and gives it back.
      t.onmute = () => { if (now.current.running) setError('Another app is using your microphone. Close it to carry on talking.'); }; t.onunmute = () => { if (now.current.running) setError(''); };
    }
    return s;
  };
  /** A headset went in or came out: the conversation goes on with the microphone there is now. */
  const swap = async () => {
    if (!now.current.running || preview) return;
    try { const s = await mic(true), t = s.getAudioTracks()[0]; await pc.current?.getSenders?.().find((x) => x.track?.kind === 'audio' || !x.track)?.replaceTrack(t); setError(''); }
    catch { setError('We can’t hear you now. Check your microphone or headset.'); }
  };
  const disconnect = () => {
    now.current.running = false; clearTimeout(lostTimer.current); clearTimeout(byeTimer.current); voices.current.theirs.stop(); voices.current.mine.stop();
    stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream.current = null; dc.current?.close(); dc.current = null; pc.current?.close(); pc.current = null; if (audio.current) audio.current.srcObject = null;
  };
  useEffect(() => { mounted.current = true; const other = () => { const t = stream.current?.getAudioTracks()[0]; if (now.current.running && t && t.readyState === 'ended') void swap(); }; navigator.mediaDevices?.addEventListener?.('devicechange', other); return () => { mounted.current = false; navigator.mediaDevices?.removeEventListener?.('devicechange', other); disconnect(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = async () => {
    const n = now.current; if (n.finishing || !sessionId.current) return;
    n.finishing = true; n.running = false; clearTimeout(byeTimer.current); clearTimeout(lostTimer.current); if (n.talking) n.spoke += performance.now() - n.since; setSpoke(Math.round(n.spoke / 1000)); setPhase('closing');
    if (lastOpen('partner')) partnerDone(true);
    const wasTalking = n.talking; stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); audio.current?.pause();
    if (wasTalking) send({ type: 'input_audio_buffer.commit' });
    setStatus('feedback'); setError('');
    // The last words are still being written down.
    if (wasTalking || lastOpen('learner')) await new Promise((r) => window.setTimeout(r, 1200)); disconnect();
    await queue.current;
    try { await onDone(sessionId.current, turnsOf(list.current)); if (mounted.current) setStatus('complete'); }
    catch (e) { if (mounted.current) { setError(saidOr(e, 'We couldn’t get the feedback just now. Try again in a moment. The conversation is still here.')); setStatus('ended'); } }
    finally { n.finishing = false; }
  };

  /** The time is over and nobody has said goodbye yet. */
  const sayBye = () => {
    const n = now.current; if (n.closing || n.responding || !n.running) return;
    n.closing = n.bye = true; send(ONLY_LISTEN); if (n.talking) { send({ type: 'input_audio_buffer.commit' }); n.talking = false; } setPhase('closing');
    // Said beside the scene, not in its place: the partner keeps the role, the level and the voice for the goodbye.
    send(say(`FINAL CUE: the speaking task time has ended. You are still ${clean(config.partnerRole)}. React in a few words to what was just said, then say a warm, short goodbye that fits the scene, WITHOUT a new question. One or two short sentences.`)); send({ type: 'response.create' });
  };
  const heardBye = () => { const n = now.current; clearTimeout(byeTimer.current); byeTimer.current = window.setTimeout(() => void finish(), n.talking ? 4000 : Math.min(1800, Math.max(500, deadline.current + OVER * 1000 - Date.now()))); };

  const onEvent = (e: { type: string; [k: string]: unknown }) => {
    const n = now.current, itemId = String(e.item_id ?? '');
    switch (e.type) {
      case 'input_audio_buffer.speech_started': {
        n.talking = true; n.since = performance.now();
        // Someone who is interrupted stops. The service stops too; this is for the moment until it does.
        if (n.responding && !n.closing && audio.current) audio.current.muted = true;
        const p = lastOpen('partner'); if (p && n.from && !n.closing) partnerDone(true);
        put(itemId || 'you' + ++n.n, 'learner', { open: true }); if (n.bye) clearTimeout(byeTimer.current); else setPhase('hearing');
        if (!n.wrapping) setStatus('speaking'); progress(); break;
      }
      case 'input_audio_buffer.speech_stopped': n.talking = false; n.spoke += performance.now() - (n.since || performance.now()); if (n.bye) heardBye(); else setPhase('thinking'); if (!n.wrapping) setStatus('listening'); progress(); break;
      case 'conversation.item.input_audio_transcription.delta': { const id = itemId || lastOpen('learner')?.id; if (id) put(id, 'learner', { text: (list.current.find((s) => s.id === id)?.text ?? '') + String(e.delta ?? '') }); break; }
      case 'conversation.item.input_audio_transcription.completed': case 'conversation.item.input_audio_transcription.failed': {
        const id = itemId || lastOpen('learner')?.id || 'you' + ++n.n, text = String(e.transcript ?? '');
        if (text.trim()) put(id, 'learner', { text, open: false }); else drop(id); progress(); break;
      }
      case 'response.created': n.responding = true; n.from = 0; if (n.last && !n.closing) { n.bye = true; send(ONLY_LISTEN); } if (!n.closing) setPhase('thinking'); break;
      case 'output_audio_buffer.started': n.from = performance.now(); if (audio.current) audio.current.muted = false; setPhase(n.bye ? 'closing' : 'speaking'); break;
      case 'response.output_audio_transcript.delta': if (n.responding) { const s = lastOpen('partner'); put(s?.id ?? 'they' + ++n.n, 'partner', { text: (s?.text ?? '') + String(e.delta ?? '') }); } break;
      case 'response.output_audio_transcript.done': if (n.responding) { put(lastOpen('partner')?.id ?? 'they' + ++n.n, 'partner', { text: String(e.transcript ?? '') }); if (n.phase === 'thinking') setPhase('speaking'); } break;
      case 'output_audio_buffer.stopped': partnerDone(false); if (audio.current) audio.current.muted = false; if (n.bye) heardBye(); else setPhase(n.talking ? 'hearing' : 'yours'); break;
      case 'output_audio_buffer.cleared': if (lastOpen('partner')) partnerDone(true); n.responding = false; if (n.bye) heardBye(); else setPhase(n.talking ? 'hearing' : 'yours'); break;
      case 'response.done': {
        const s = (e.response as { status?: string })?.status;
        if (s === 'cancelled') { if (lastOpen('partner')) partnerDone(true); n.responding = false; if (!n.talking && !n.bye) setPhase('yours'); }
        else if (s === 'failed') { n.responding = false; if (n.bye) void finish(); else { setPhase('yours'); setError('Your partner didn’t catch that. Say it again.'); } }
        break;
      }
      // Other messages about errors don't end the conversation (the service says so); a lost connection is seen below.
    }
    if (e.type === 'output_audio_buffer.started') setError('');
  };

  // The time: the partner is told when to draw to a close, and says goodbye itself.
  useEffect(() => {
    if (!ACTIVE.includes(status)) return;
    const timer = window.setInterval(() => {
      const n = now.current; if (!n.running || !deadline.current) return;
      const left = (deadline.current - Date.now()) / 1000; setRemaining(Math.ceil(left));
      if (left <= WRAP && !n.wrapping) { n.wrapping = true; setStatus('wrapping-up'); send(say('TIME CHECK: about 20 seconds remain. Start to bring this scene to its natural end in the next short exchange: agree, decide or thank, as people do. Do not introduce another topic. Do not mention the time.')); progress(); }
      if (left <= LAST && !n.last) { n.last = true; if (!n.responding) send(say('FINAL CUE: the next thing you say is your last. React briefly to what the learner said, then say goodbye in your role, WITHOUT a new question.')); else n.last = false; }
      if (left <= 0 && !n.bye && (!n.talking || left <= -FINISH_SENTENCE)) sayBye();
      if (left <= -OVER) void finish();
    }, 250);
    return () => window.clearInterval(timer);
  }, [status, config.seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (focusChoice: number | null) => {
    const n = now.current; if (n.running || n.status === 'connecting') return;
    Object.assign(n, { help: false, muted: false, wrapping: false, last: false, bye: false, closing: false, responding: false, talking: false, finishing: false, from: 0, n: 0, spoke: 0, since: 0 });
    clearTimeout(checkTimer.current); setChecking(''); setSpoke(0); setStatus('connecting'); setPhase('connecting'); change([]); setError(''); setCut(false); setHelp(false); setMuted(false); setTapToHear(false); setRemaining(config.seconds); sessionId.current = ''; deadline.current = 0; voices.current.theirs.wake();
    let ready = false;
    try {
      if ((!preview && !navigator.mediaDevices?.getUserMedia) || !window.RTCPeerConnection) throw Error('Use an up-to-date browser and allow the microphone.');
      const own = preview ? null : await mic();
      ready = true;
      if (!mounted.current) return disconnect();
      const connection = new RTCPeerConnection(), channel = connection.createDataChannel('oai-events'); pc.current = connection; dc.current = channel;
      connection.ontrack = (e) => { voices.current.theirs.listen(e.streams[0]); if (audio.current) { audio.current.srcObject = e.streams[0]; audio.current.muted = false; void audio.current.play().catch(() => setTapToHear(true)); } };
      if (own) own.getTracks().forEach((t) => connection.addTrack(t, own)); else connection.addTransceiver('audio', { direction: 'recvonly' });
      channel.onopen = () => { n.running = true; setStatus('listening'); setPhase('thinking'); progress(); send({ type: 'response.create' }); };
      channel.onmessage = (e) => { try { onEvent(JSON.parse(e.data)); } catch { /* not one of ours */ } };
      const gone = () => { if (!n.running) return; if (n.bye) return void finish(); setCut(true); void finish(); };
      connection.onconnectionstatechange = () => {
        const s = connection.connectionState; clearTimeout(lostTimer.current);
        if (s === 'connected' && n.phase === 'lost') { setPhase('yours'); setError(''); }
        if (!n.running) return;
        if (s === 'failed' || s === 'closed') gone();
        // A phone that changes from one network to another is often back in a moment.
        else if (s === 'disconnected') { setPhase('lost'); lostTimer.current = window.setTimeout(gone, 8000); }
      };
      channel.onclose = gone;
      const offer = await connection.createOffer(); await connection.setLocalDescription(offer);
      const got = await speakingCall<{ sdp: string; sessionId: string; deadline: number; seconds: number; focus: string }>({ ...base, action: 'start', sdp: offer.sdp, focusChoice, preview });
      if (!mounted.current) { disconnect(); void speakingCall({ ...base, action: 'finish', sessionId: got.sessionId, turns: [] }).catch(() => {}); return; }
      sessionId.current = got.sessionId; deadline.current = got.deadline; setRemaining(got.seconds); setFocus(got.focus);
      await connection.setRemoteDescription({ type: 'answer', sdp: got.sdp });
    } catch (e) {
      disconnect(); setStatus('ready'); setError(micError(e as Error, ready));
      if (sessionId.current) void speakingCall({ ...base, action: 'finish', sessionId: sessionId.current, turns: [], unopened: true }).catch(() => {});
    }
  };
  /** Lets go of a microphone that was only being checked. */
  const letGo = () => { stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream.current = null; voices.current.mine.stop(); setChecking(''); };
  return {
    status, phase, spoke, checking, said, turns: turnsOf(said), error, setError, remaining, help, muted, focus, tapToHear, cut, voices, deadline, sessionId, audio, start, finish, mic,
    /** Wakes the service while the learner reads, so that the first word comes sooner. It opens no conversation. */
    wake: () => { if (!woken.current && !onDevice) { woken.current = true; void speakingCall({ ...base, action: 'wake' }).catch(() => { woken.current = false; }); } },
    /** The learner hears nothing and nothing is sent: the page shows that the microphone picks them up. */
    check: async () => {
      setError(''); setChecking('asking'); voices.current.mine.wake();
      try { await mic(); if (!mounted.current) return; setChecking('on'); clearTimeout(checkTimer.current); checkTimer.current = window.setTimeout(() => { if (now.current.status === 'connecting' || now.current.running) return; letGo(); }, 45000); }
      catch (e) { setChecking(''); setError(micError(e as Error)); }
    },
    running: () => now.current.running, setStatus, reset: () => { change([]); setCut(false); },
    /** An earlier conversation that never got its feedback. */
    take: (id: string, turns: { role: Said['role']; text: string; at: number }[]) => { sessionId.current = id; change(turns.map((t, i) => ({ ...t, id: String(i), open: false }))); },
    mute: () => { const next = !now.current.muted; now.current.muted = next; stream.current?.getAudioTracks().forEach((t) => { t.enabled = !next; }); setMuted(next); },
    askHelp: () => { now.current.help = !now.current.help; setHelp(now.current.help); progress(); },
    hear: () => void audio.current?.play().then(() => setTapToHear(false)).catch(() => {}),
    /** A teacher trying it out types what a learner might say. */
    type: (text: string) => { const n = now.current; if (!text.trim() || n.closing || n.responding) return false; put('you' + ++n.n, 'learner', { text: text.trim(), open: false }); progress(); send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: text.trim() }] } }); send({ type: 'response.create' }); return true; },
  };
}
export type Talk = ReturnType<typeof useTalk>;
