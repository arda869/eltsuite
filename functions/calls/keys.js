// Which of Cloudflare's secrets the server has: two for the relay, two for class calls. Written at each release by
// preflight.mjs; names only.
// Class calls can't be turned on, keys or no keys, until the journeys with seven and with thirteen people
// (test/own-rooms-ui.mjs) have passed from start to finish. Only a release that changes this line opens them.
// Until then those two run in pr-checks.yml (“calls”), where they don’t hold a release. Once they have passed there, move them
// into .github/release-checks.yml, and only then change this line.
export const CLASS_CALLS_PROVEN = false;
export function callKeys(env = process.env) {
  const has = (k) => env['ELT_CALLS_' + k] === 'true';
  const keys = { id: has('TURN_ID'), token: has('TURN_TOKEN'), appId: has('SFU_ID'), appToken: has('SFU_TOKEN') };
  return { keys, connected: keys.id && keys.token, classes: CLASS_CALLS_PROVEN && keys.appId && keys.appToken, proven: CLASS_CALLS_PROVEN };
}
