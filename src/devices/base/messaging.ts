// firebase/messaging, for every page of ours: see where.ts. A function used for the first time is added here.
import * as real from 'firebase/messaging';
import { via } from './where';

export const deleteToken = via('messaging', 'deleteToken', real.deleteToken);
export const getMessaging = via('messaging', 'getMessaging', real.getMessaging);
export const getToken = via('messaging', 'getToken', real.getToken);
export const isSupported = via('messaging', 'isSupported', real.isSupported);
