import {onCall} from '../costs/callable.js';
import { getFirestore } from 'firebase-admin/firestore';
import { generateGame } from './ai.js';
export const classroomGameDraft = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, timeoutSeconds: 300 }, req => generateGame(getFirestore(), req.auth, req.data || {}, undefined));
