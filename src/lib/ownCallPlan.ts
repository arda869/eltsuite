// The decisions of our own calls (ownCall.ts), apart from the browser, so each can be checked by itself.

/** What to send for a picture drawn small (0), middle (1) or large (2): its height, pictures a second and most bits a second. */
export const sendFor = (layer: number) => (layer <= 0 ? { height: 180, fps: 15, bits: 180_000 } : layer === 1 ? { height: 360, fps: 24, bits: 500_000 } : { height: 720, fps: 24, bits: 1_240_000 });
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
/** Whose connection is gone. The other's page tells us it is there every few seconds: when that stops too, it is theirs. */
export const whoseFault = (o: { online: boolean; heardAgo: number }): 'mine' | 'theirs' => (o.online && o.heardAgo > 16_000 ? 'theirs' : 'mine');

export const quality = (lossShare: number, roundTripMs: number): 'good' | 'warning' | 'bad' => (lossShare > 0.12 || roundTripMs > 900 ? 'bad' : lossShare > 0.04 || roundTripMs > 450 ? 'warning' : 'good');

/** Turned off by the teacher, and not turned on again by its owner since. */
export const heldOff = (offAt: number | undefined, onAt: number | undefined) => !!offAt && offAt >= (onAt ?? 0);
/** Which of the two makes the connection: the same answer on both sides. */
export const leads = (mine: string, theirs: string) => mine < theirs;
