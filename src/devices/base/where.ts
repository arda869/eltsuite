// Is this page a device on the desk of “As a learner” (src/devices)? A device is a real page of ours that must never
// reach the real database. device.html says so in its first line, and the desk marks the frame, so a page that finds its
// way into the frame by itself is held to the same.
//
// Every use of Firebase in src goes through the files beside this one (scripts/device-layer.mjs sends it here). On every
// other page they are Firebase’s own functions, chosen once as the file loads. On a device each call goes to the stand-in
// (src/devices/frame), and with no stand-in it is refused.
const framed = () => { try { return !!window.frameElement?.hasAttribute('data-device-frame'); } catch { return false; } };
export const onDevice = typeof document !== 'undefined' && (document.documentElement?.hasAttribute?.('data-device') || framed());

export type StandIn = Record<'app' | 'auth' | 'database' | 'firestore' | 'functions' | 'messaging', Record<string, unknown>>;
let stand: StandIn | null = null;
export const useStandIn = (s: StandIn) => { stand = s; };

/** Firebase’s own function; on a device, the stand-in’s of the same name. */
export function via<T>(part: keyof StandIn, name: string, real: T): T {
  if (!onDevice) return real;
  return ((...a: unknown[]) => {
    const f = stand?.[part][name];
    if (typeof f !== 'function') throw Object.assign(new Error(`Not on a device: ${part}/${name}`), { code: 'unavailable' });
    return f(...a);
  }) as T;
}
