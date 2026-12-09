import { PROVEN_MODELS } from '../../functions/ai/models.js';

// Treat a model as having passed the side-by-side test for some jobs while a
// check runs, so adapter and budget tests can still reach it. Restored after.
export async function asProven(routes, work) {
  const before = structuredClone(PROVEN_MODELS);
  for (const [job, model] of Object.entries(routes)) (PROVEN_MODELS[job] ??= []).push({ model, tested: 'test', result: 'test only' });
  try { return await work(); }
  finally {
    for (const key of Object.keys(PROVEN_MODELS)) delete PROVEN_MODELS[key];
    Object.assign(PROVEN_MODELS, before);
  }
}
