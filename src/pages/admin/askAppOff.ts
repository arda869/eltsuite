import { ask } from '../../lib/ask';

// Before an app is turned off for many teachers at once (Super Admin's Apps, an organisation's Rules).
export const askAppOff = (app: string, who: string) =>
  ask(`Turn ${app} off for ${who}? They can’t open it until you turn it on again. Nothing is deleted, and nothing changes for learners.`, { ok: `Turn ${app} off` });
