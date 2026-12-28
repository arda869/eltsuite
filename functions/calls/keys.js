// Which of the relay's two secrets the server has. Written at each release by preflight.mjs; names only.
export function callKeys(env = process.env) {
  const keys = { id: env.ELT_CALLS_TURN_ID === 'true', token: env.ELT_CALLS_TURN_TOKEN === 'true' };
  return { keys, connected: keys.id && keys.token };
}
