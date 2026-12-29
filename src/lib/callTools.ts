import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { ask } from './ownCall';

// Which tool each kind of call uses (admin/calls), set by a super admin. The server reads it when a call
// starts (functions/calls/own-core.js), so a call that is on keeps the tool it started with. Not set: Daily.
export type CallTools = { oneToOne?: 'own' | 'daily'; together?: 'own' | 'daily'; weekLimit?: boolean };
export const watchCallTools = (on: (t: CallTools) => void, bad: () => void) => onSnapshot(doc(db, 'admin', 'calls'), (s) => on((s.data() ?? {}) as CallTools), bad);
export const saveCallTools = (t: CallTools) => setDoc(doc(db, 'admin', 'calls'), { ...t, at: serverTimestamp() }, { merge: true });

export type CallMonth = { calls?: number; minutes?: number; bytes?: number };
export const FREE_GB = 1000; // what Cloudflare gives each month
export const watchCallMonth = (on: (m: CallMonth) => void) => onSnapshot(doc(db, 'ownCallUse', new Date().toISOString().slice(0, 7)), (s) => on((s.data() ?? {}) as CallMonth), () => on({}));
/** Said from 70% of the free data on, so there is time to do something. */
export function dataWarning(bytes: number): string {
  const gb = bytes / 1e9;
  if (gb >= FREE_GB) return `This month’s free ${FREE_GB.toLocaleString('en-GB')} GB is used up. Cloudflare charges $0.05 for each GB after it. Turn a switch off here to go back to Daily.`;
  return gb >= FREE_GB * 0.7 ? `Calls have used ${Math.round(gb)} of this month’s ${FREE_GB.toLocaleString('en-GB')} free GB. After that, Cloudflare charges $0.05 for each GB.` : '';
}

export type ToolState = { ready: boolean; missing: string[]; classReady?: boolean; classMissing?: string[]; /** Class calls are still being tested, so nobody can choose a class yet. */ classTesting?: boolean };
export type ChosenClass = { id: string; name: string; teacher: string; learners: number; own: boolean };
export const askClasses = () => ask<{ classes: ChosenClass[] }>({ do: 'classes' }).then((x) => x.classes);
/** `now`: 'later' while someone is in the class's room, as a call that is on keeps its tool. */
export const chooseClass = (which: { class: string } | { code: string }, on: boolean) => ask<{ now: 'own' | 'daily' | 'later' | 'none'; classes: ChosenClass[] }>({ do: 'class', ...which, on });
export const askToolState = () => ask<ToolState>({ do: 'tools' });
type Step = { class?: { send?: string; name?: string; answer?: string; take?: string; offer?: string }; classProblem?: 'refused' | 'down' };
/** Sends a sound to Cloudflare as a class call does, and is sent it back. Nobody else is in it. */
export async function tryClassCalls(): Promise<'works' | 'refused' | 'down' | 'blocked'> {
  const ice = [{ urls: 'stun:stun.cloudflare.com:3478' }], [a, b] = [0, 1].map(() => new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' })), ctx = new AudioContext();
  const step = async (d: object) => { const r = await ask<Step>({ do: 'check', ...d }); if (!r.class) throw Error(r.classProblem ?? 'down'); return r.class; };
  const settled = async (pc: RTCPeerConnection) => { for (let i = 0; i < 8 && pc.iceGatheringState !== 'complete'; i++) await new Promise((r) => setTimeout(r, 100)); return pc.localDescription!.sdp; };
  try {
    const tr = a.addTransceiver(tone(ctx), { direction: 'sendonly' });
    await a.setLocalDescription(await a.createOffer());
    const sent = await step({ step: 'send', offer: await settled(a), mid: tr.mid });
    await a.setRemoteDescription({ type: 'answer', sdp: sent.answer! });
    for (let i = 0; i < 40 && a.connectionState !== 'connected'; i++) await new Promise((r) => setTimeout(r, 250));
    if (a.connectionState !== 'connected') return 'blocked';
    const got = await step({ step: 'take', send: sent.send, take: sent.name });
    await b.setRemoteDescription({ type: 'offer', sdp: got.offer! });
    await b.setLocalDescription(await b.createAnswer());
    await step({ step: 'answer', take: got.take, answer: await settled(b) });
    return (await arrives(b)) ? 'works' : 'blocked';
  } catch (e) { return (e as Error).message === 'refused' ? 'refused' : 'down'; } finally { a.close(); b.close(); void ctx.close(); }
}
// A tone to send: a sound with nothing in it isn't sent at all.
function tone(ctx: AudioContext) {
  const out = ctx.createMediaStreamDestination(), o = ctx.createOscillator();
  o.connect(out);
  o.start();
  void ctx.resume();
  return out.stream.getAudioTracks()[0];
}
async function arrives(pc: RTCPeerConnection) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const s = [...(await pc.getStats()).values()] as { type: string; packetsReceived?: number }[];
    if (s.some((x) => x.type === 'inbound-rtp' && (x.packetsReceived ?? 0) > 20)) return true;
  }
  return false;
}
/** Sends a sound to itself through the relay, and nowhere else, as a call would. */
export async function tryRelay(): Promise<'works' | 'refused' | 'noKey' | 'down' | 'blocked'> {
  let got: ToolState & { ice?: RTCIceServer[]; refused?: boolean };
  try { got = await ask({ do: 'check' }); } catch { return 'down'; }
  if (!got.ready) return 'noKey';
  if (!got.ice) return got.refused ? 'refused' : 'down';
  const [a, b] = [0, 1].map(() => new RTCPeerConnection({ iceServers: got.ice, iceTransportPolicy: 'relay' }));
  const ctx = new AudioContext();
  try {
    // The ways through found before the other side is ready wait for it.
    const found = new Map([[a, [] as RTCIceCandidate[]], [b, [] as RTCIceCandidate[]]]);
    let met = false;
    for (const [from, to] of [[a, b], [b, a]]) from.onicecandidate = (e) => { if (!e.candidate) return; if (met) void to.addIceCandidate(e.candidate).catch(() => {}); else found.get(to)!.push(e.candidate); };
    a.addTrack(tone(ctx));
    await a.setLocalDescription(await a.createOffer());
    await b.setRemoteDescription(a.localDescription!);
    await b.setLocalDescription(await b.createAnswer());
    await a.setRemoteDescription(b.localDescription!);
    met = true;
    for (const [pc, all] of found) for (const c of all) void pc.addIceCandidate(c).catch(() => {});
    return (await arrives(b)) ? 'works' : 'blocked';
  } finally { a.close(); b.close(); void ctx.close(); }
}
