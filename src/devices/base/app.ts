// firebase/app, for every page of ours: see where.ts. A function used for the first time is added here.
import * as real from 'firebase/app';
import { via } from './where';

export const deleteApp = via('app', 'deleteApp', real.deleteApp);
export const initializeApp = via('app', 'initializeApp', real.initializeApp);
export const onLog = via('app', 'onLog', real.onLog);
