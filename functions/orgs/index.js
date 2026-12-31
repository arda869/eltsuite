import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { putOut } from '../calls/classCall.js';
import { callKeys } from '../calls/keys.js';
import { sfuService } from '../calls/sfu.js';
import { refreshClassDocumentAccess } from '../collab/access.js';
import { syncNotebookAccess } from '../collab/notebook.js';
import { syncClassAccess } from '../learning/class-access.js';
import { closeRoomTo } from '../learning/class-room.js';
import { daily } from '../learning/recording-core.js';
import { finishLeaving, organisationTeacherService } from './leave-core.js';

// Out of an organisation, and out of its classes (leave-core.js). The keys of the video services stay here; without
// them, a class's room is changed by scripts/video.mjs.
const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const rooms = process.env.ELT_RECORDING_CONNECTED === 'true', { classes: calls } = callKeys();
const key = rooms ? defineSecret('DAILY_API_KEY') : null;
const appId = calls ? defineSecret('CLOUDFLARE_SFU_APP_ID') : null, appToken = calls ? defineSecret('CLOUDFLARE_SFU_APP_TOKEN') : null;
export const secrets = [...(rooms ? [key] : []), ...(calls ? [appId, appToken] : [])];

export const here = () => {
  const db = getFirestore(), rtdb = getDatabase(undefined, RTDB), api = rooms ? daily(key.value()) : null;
  const sfu = calls ? sfuService({ appId: appId.value().trim(), token: appToken.value().trim() }) : null;
  return {
    db, rtdb,
    tools: {
      access: async (classId) => {
        await syncClassAccess(db, rtdb, classId);
        await syncNotebookAccess(db, rtdb, classId, Date.now());
        await refreshClassDocumentAccess(db, rtdb, classId, Date.now());
      },
      call: async ({ classId, uid, name }) => {
        await putOut({ db, rtdb, sfu, classId, uid });
        await closeRoomTo({ db, api, classId, name });
      },
    },
  };
};

export const organisationTeacher = onCall({ region: 'us-central1', secrets, maxInstances: 10, timeoutSeconds: 300, memory: '512MiB' }, async (req) => {
  try {
    return await organisationTeacherService(here(), req.auth, req.data);
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    console.error('organisationTeacher failed', req.data?.action, String(e?.message ?? e));
    throw new HttpsError('internal', 'Something went wrong. Try again in a moment.');
  }
});

/** Finishes what a request left half done. It waits a little first: the request itself nearly always finishes. */
export const organisationLeaver = onDocumentWritten({ document: 'orgLeavers/{id}', region: 'us-central1', secrets, maxInstances: 5, timeoutSeconds: 540, memory: '512MiB', retry: true }, async (event) => {
  const was = event.data?.before.data(), now = event.data?.after.data();
  if (!now || now.state === 'done' || was?.run === now.run) return;
  await new Promise((done) => setTimeout(done, 30_000));
  await finishLeaving(here(), event.data.after.ref.path);
});
