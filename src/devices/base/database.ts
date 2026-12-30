// firebase/database, for every page of ours: see where.ts. A function used for the first time is added here.
import * as real from 'firebase/database';
import { via } from './where';

export const get = via('database', 'get', real.get);
export const getDatabase = via('database', 'getDatabase', real.getDatabase);
export const limitToLast = via('database', 'limitToLast', real.limitToLast);
export const onChildAdded = via('database', 'onChildAdded', real.onChildAdded);
export const onChildChanged = via('database', 'onChildChanged', real.onChildChanged);
export const onChildRemoved = via('database', 'onChildRemoved', real.onChildRemoved);
export const onDisconnect = via('database', 'onDisconnect', real.onDisconnect);
export const onValue = via('database', 'onValue', real.onValue);
export const push = via('database', 'push', real.push);
export const query = via('database', 'query', real.query);
export const ref = via('database', 'ref', real.ref);
export const remove = via('database', 'remove', real.remove);
export const runTransaction = via('database', 'runTransaction', real.runTransaction);
export const serverTimestamp = via('database', 'serverTimestamp', real.serverTimestamp);
export const set = via('database', 'set', real.set);
export const update = via('database', 'update', real.update);
