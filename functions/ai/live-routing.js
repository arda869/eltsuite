import { getFirestore } from 'firebase-admin/firestore';
import { modelFor, reasoningFor, mediaModelFor, provenRouting, lessonRouting, TEXT_ACTIONS } from './models.js';
import { GenerationError } from './errors.js';

export const LIVE_ROUTING_DOCUMENT = 'aiRouting/settings';

// No process cache: an administrator's saved choice is used by the next request,
// including requests handled by an already warm function instance.
export async function liveModelFor(name, requested, { db } = {}) {
  return (await liveRoutingFor(name, requested, { db })).model;
}

// Model and reasoning come from the same snapshot, so an admin save cannot mix
// a new model with the previous model's thinking level in a running request.
// scope 'lesson': the job is part of making a whole lesson, which a slower model does not do.
export async function liveRoutingFor(name, requested, { db, scope } = {}) {
  const resolve = saved => {
    const settings = scope === 'lesson' ? lessonRouting(name, saved) : provenRouting(saved);
    const model = modelFor(name, requested, settings.routes);
    return { model, effort: reasoningFor(name, model, settings.thinking) };
  };
  if (!TEXT_ACTIONS.some(action => action.id === name) || (!db && !process.env.K_SERVICE && !process.env.FIRESTORE_EMULATOR_HOST)) return resolve({});
  try {
    const snapshot = await (db ?? getFirestore()).doc(LIVE_ROUTING_DOCUMENT).get();
    return resolve(snapshot.exists ? snapshot.data() : {});
  } catch {
    throw new GenerationError('provider');
  }
}

export async function liveMediaModelFor(name, requested, { db, now } = {}) {
  return readLiveRoute((...route) => mediaModelFor(...route, now), name, requested, db);
}

async function readLiveRoute(resolve, name, requested, db) {
  if (!db && !process.env.K_SERVICE && !process.env.FIRESTORE_EMULATOR_HOST) return resolve(name, requested, {});
  try {
    const snapshot = await (db ?? getFirestore()).doc(LIVE_ROUTING_DOCUMENT).get();
    return resolve(name, requested, snapshot.exists ? snapshot.data()?.routes : {});
  } catch {
    // Do not silently send content to a different provider if the route cannot be read.
    throw new GenerationError('provider');
  }
}
