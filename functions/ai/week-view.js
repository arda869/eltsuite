import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore} from 'firebase-admin/firestore';
import {isGenerationAdmin} from './allowance.js';
import {readWeeklySettings,releaseLost,weekView} from './weekly.js';
// A teacher's own week of AI, as percentages. It reads; the only thing it changes is to let go of jobs that never came back.
export async function teacherWeek(db,auth,data={}){
 if(!auth||auth.token?.proxyBy)throw new HttpsError('unauthenticated','Sign in with your own account.');
 const settings=await readWeeklySettings(db);
 if(!settings.on)return {on:false};
 if((await db.doc('users/'+auth.uid).get()).get('role')!=='teacher')throw new HttpsError('permission-denied','This is for teachers.');
 const isAdmin=await isGenerationAdmin(db,auth);
 if(!isAdmin)await releaseLost(db,{uid:auth.uid}).catch(()=>console.error('ai_week_release_failed'));
 return weekView(db,auth.uid,{isAdmin,settings,classId:data?.classId??''});
}
export const aiWeek=onCall({region:'us-central1',maxInstances:5,timeoutSeconds:30},req=>teacherWeek(getFirestore(),req.auth,req.data));
