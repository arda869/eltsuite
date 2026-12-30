// firebase/functions, for every page of ours: see where.ts. A function used for the first time is added here.
import * as real from 'firebase/functions';
import { via } from './where';

export const getFunctions = via('functions', 'getFunctions', real.getFunctions);
export const httpsCallable = via('functions', 'httpsCallable', real.httpsCallable);
