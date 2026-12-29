// Which of Cloudflare's secrets the server has: two for the relay, two for class calls. Written at each release by
// preflight.mjs; names only.
// Class calls may be chosen: seven whole pages, and a class of 13 (three whole pages and ten who only send), have passed from
// start to finish and now hold every release (.github/release-checks.yml). This turns nothing on: a class uses our own tool only
// when both keys for class calls are there and a super admin has chosen that class. `false` shuts them all again, keys or no keys.
export const CLASS_CALLS_PROVEN = true;
export function callKeys(env = process.env) {
  const has = (k) => env['ELT_CALLS_' + k] === 'true';
  const keys = { id: has('TURN_ID'), token: has('TURN_TOKEN'), appId: has('SFU_ID'), appToken: has('SFU_TOKEN') };
  return { keys, connected: keys.id && keys.token, classes: CLASS_CALLS_PROVEN && keys.appId && keys.appToken, proven: CLASS_CALLS_PROVEN };
}
