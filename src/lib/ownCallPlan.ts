// The decisions of our own calls (ownCall.ts), apart from the browser, so each can be checked by itself.

/** What to send for a picture drawn small (0), middle (1) or large (2): its height, pictures a second and most bits a second. */
export const sendFor = (layer: number) => (layer <= 0 ? { height: 180, fps: 15, bits: 180_000 } : layer === 1 ? { height: 360, fps: 24, bits: 500_000 } : { height: 720, fps: 24, bits: 1_240_000 });
// ---- a class call: everybody sees everybody, so what costs is the small faces, sent to each person in the class.
/** The size of someone's picture to ask for. `high`: how high it is drawn here, in the screen's own pixels; 0: nowhere in sight.
 *  A face is small, the teacher at most middle, and only one somebody made larger is ever sent large. -1: not asked for. */
export const askFor = (o: { high: number; teacher: boolean; larger: boolean }) => {
  if (!o.high) return -1;
  const fits = o.high <= 200 ? 0 : o.high <= 400 ? 1 : 2;
  return Math.min(fits, o.larger ? 2 : o.teacher ? 1 : 0);
};
/** The three sizes a camera is sent in. The small one is calm while its owner is quiet, and smooth while they speak; the
 *  larger ones are only made while somebody asks for them. `most`: the largest size asked for. `short`: the camera's short side. */
export const classSizes = (o: { talking: boolean; most: number; short: number }) => [0, 1, 2].map((i) => {
  const s = sendFor(i), calm = i === 0 && !o.talking;
  return { active: i <= Math.max(0, o.most), maxBitrate: calm ? CALM.bits : s.bits, maxFramerate: calm ? CALM.fps : s.fps, scaleResolutionDownBy: Math.max(1, o.short / s.height) };
});
export const CALM = { fps: 9, bits: 85_000 };
/** Whether our own small picture is the smooth one: for the two loudest, and for a few seconds after they stop. */
export const isTalking = (o: { mine: number; others: number[]; lastAt: number; now: number }) => (o.mine > 0.02 && o.others.filter((x) => x > o.mine).length < 2) || o.now - o.lastAt < 5000;
/** Asks the browser to send almost nothing on this line of an answer while nobody speaks (Opus DTX). */
export const quietWhenSilent = (sdp: string, mid: string) => sdp.split(/(?=^m=)/m).map((m) => {
  if (!m.startsWith('m=audio') || !new RegExp(`^a=mid:${mid}\\r?$`, 'm').test(m)) return m;
  const opus = /^a=rtpmap:(\d+) opus\//im.exec(m)?.[1];
  if (!opus || /usedtx=1/.test(m)) return m;
  const has = new RegExp(`^(a=fmtp:${opus} [^\\r\\n]*)`, 'm');
  return has.test(m) ? m.replace(has, '$1;usedtx=1') : m.replace(new RegExp(`^(a=rtpmap:${opus} [^\\r\\n]*)(\\r?\\n)`, 'm'), `$1$2a=fmtp:${opus} usedtx=1$2`);
}).join('');

export const VOICE_BITS = 40_000;
export const SCREEN_BITS = 1_500_000;

/** Only an address of the relay may leave this browser when the other person mustn't see where it is. */
export const mayTell = (candidate: string, relayOnly: boolean) => !relayOnly || / typ relay( |$)/.test(candidate);

export const LOST_AFTER = 2000; // the notice shows after this long without the other's sound
/** What to do about a connection that is down: wait, look for a new way through, or start a new connection.
 *  `down`: for how long, ms. `tries`: how often something was tried since it last worked. `since`: ms since the last try. */
export function nextMove(o: { down: number; tries: number; since: number; online: boolean; failed: boolean }): 'wait' | 'ice' | 'fresh' {
  if (!o.online) return 'wait'; // nothing can be told to the other browser; it is tried the moment we are back
  if (!o.tries) return o.failed || o.down >= 1200 ? 'ice' : 'wait';
  if (o.since < Math.min(6000 + 1500 * o.tries, 15000)) return 'wait';
  return o.tries < 2 ? 'ice' : 'fresh';
}
/** How long a class call waits before it tries a connection again: at once, then a little longer each time. */
export const retryAfter = (tries: number) => (tries <= 0 ? 0 : Math.min(1000 * 2 ** (tries - 1), 10_000));
/** Whether a connection of a class call still works, by what it says itself: the answers to the browser's own checks (ICE),
 *  which come every few seconds also when everybody is silent and no camera is on, and any byte at all. Never by sound or
 *  pictures alone. A count can go down when the browser forgets an old way through, so any change is a sign. */
export const signOfLife = (was: { answers: number; bytes: number }, now: { answers: number; bytes: number }) => now.answers !== was.answers || now.bytes !== was.bytes;
/** `ever`: this connection has been up. A new one gets longer, or a slow computer would never finish making one.
 *  `quietLooks`: times in a row we looked and there was no sign; a page that was too busy to look proves nothing. */
export const isDead = (o: { up: boolean; ever: boolean; quietFor: number; quietLooks: number; downFor: number }) => (o.up ? o.quietFor > 9000 && o.quietLooks >= 4 : o.quietLooks >= 2 && o.downFor > (o.ever ? 4000 : 12000));
/** Something about the network changed: is a connection that isn't up given up at once? Browsers also say so when only their guess
 *  of the speed changed, many times a minute on a busy computer. So one still being made gets time first, or none would ever be
 *  finished, and one that broke gets a moment to come back. After that no time is lost. */
export const giveUp = (o: { up: boolean; ever: boolean; downFor: number }) => !o.up && o.downFor > (o.ever ? 2000 : 8000);
/** Whose connection is gone. The other's page tells us it is there every few seconds: when that stops too, it is theirs. */
export const whoseFault = (o: { online: boolean; heardAgo: number }): 'mine' | 'theirs' => (o.online && o.heardAgo > 16_000 ? 'theirs' : 'mine');

/** How much has come on a connection, from what the browser says of it, and whether it came through the relay: only that costs. */
export function whatCame(all: Record<string, unknown>[]) {
  const t = all.find((r) => r.type === 'transport'), pair = all.find((r) => r.id === t?.selectedCandidatePairId) ?? all.find((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded');
  return { got: Number(t?.bytesReceived ?? pair?.bytesReceived) || 0, relay: all.find((r) => r.id === pair?.localCandidateId)?.candidateType === 'relay', pair };
}
/** Ends a connection, and says how much came through the relay (`direct`: or any other way) after `seen`. A browser forgets its
 *  figures when a connection is closed, so they are read first; it is closed a third of a second later at most. */
export async function closeCounted(pc: Pick<RTCPeerConnection, 'getStats' | 'close'>, seen: number, direct = false) {
  const all = await Promise.race([pc.getStats().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 300))]);
  pc.close();
  const { got, relay } = whatCame(all ? [...all.values()] as Record<string, unknown>[] : []);
  return relay || direct ? Math.max(0, got - seen) : 0;
}
export const quality = (lossShare: number, roundTripMs: number): 'good' | 'warning' | 'bad' => (lossShare > 0.12 || roundTripMs > 900 ? 'bad' : lossShare > 0.04 || roundTripMs > 450 ? 'warning' : 'good');

/** Turned off by the teacher, and not turned on again by its owner since. */
export const heldOff = (offAt: number | undefined, onAt: number | undefined) => !!offAt && offAt >= (onAt ?? 0);
/** Whether the server closed this line of ours (`v`), as when a teacher turns a microphone off. `now`: what the record has for that
 *  kind. `had`: every line of ours it has ever had. The record can come before we know the line's name, or still be the one from
 *  before it, so a line that isn't there is closed only if it once was. */
export const closedByServer = (v: string, now: string | undefined, had: ReadonlySet<string>) => !!v && now === undefined && had.has(v);
/** Which of the two makes the connection: the same answer on both sides. */
export const leads = (mine: string, theirs: string) => mine < theirs;
