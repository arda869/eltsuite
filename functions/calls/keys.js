// Which of Cloudflare's secrets the server has: two for the relay, two for class calls. Written at each release by
// preflight.mjs; names only.
export function callKeys(env = process.env) {
  const has = (k) => env['ELT_CALLS_' + k] === 'true';
  const keys = { id: has('TURN_ID'), token: has('TURN_TOKEN'), appId: has('SFU_ID'), appToken: has('SFU_TOKEN') };
  return { keys, connected: keys.id && keys.token, classes: keys.appId && keys.appToken };
}
