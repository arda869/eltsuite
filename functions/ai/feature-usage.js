import {costContext,selectCostFeature} from '../costs/context.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { setMonthRefusal } from './budget.js';
import { monthDetails, monthOutWords, readMonth } from './month-budget.js';
import { isGenerationAdmin } from './allowance.js';
import { AI_FEATURES as ALL_AI_FEATURES, RETIRED_AI_FEATURES } from './features.js';
import { checkFeatureRelease } from './feature-release.js';
import { DAILY_JOBS, holdWeek, readWeek, readWeeklySettings } from './weekly.js';
import { needAiYes } from './permission.js';
setMonthRefusal(words=>costContext.getStore()?.weekly?new HttpsError('resource-exhausted',monthOutWords(),monthDetails()):Error(words));
// Administrative checks have their own cap and never become teacher allowances.
export const AI_FEATURES = ALL_AI_FEATURES.filter(feature => !feature.internal);
const catalog=new Map(AI_FEATURES.map(f=>[f.id,f]));
const retired=new Set(RETIRED_AI_FEATURES.map(f=>f.id));
// Asking for help with ELT Suite never takes from the week, and the week never stops it. It keeps its daily limit. The
// same goes for a task's Interaction and for what an empty task could be, which come without the teacher asking.
const UNASKED=new Set(['taskInteraction','taskSuggestions']);
const OUTSIDE_THE_WEEK=new Set(['schwa','taskInteraction','taskSuggestions']);
export function validateLimits(limits) {
 if(!limits||typeof limits!=='object'||Array.isArray(limits)||Object.keys(limits).some(id=>!catalog.has(id)&&!retired.has(id)))throw new HttpsError('invalid-argument','Choose a recognised AI feature.');
 for(const value of Object.values(limits))if(value!==null&&(!Number.isSafeInteger(value)||value<0||value>1000000))throw new HttpsError('invalid-argument','Use a whole number from 0 to 1,000,000, or unlimited.');
 return limits;
}
export function effectiveLimit(feature,limits,isAdmin=false) {
 const f=catalog.get(feature);if(!f)throw new HttpsError('internal','AI feature has no usage policy.');
 if(isAdmin)return null;
 validateLimits(limits);
 return Object.hasOwn(limits,feature)?limits[feature]:f.defaultLimit;
}
export async function usageContext(db,auth) {
 if(!auth||auth.token?.proxyBy)throw new HttpsError('unauthenticated','Sign in with your own account.');
 // Before anything is counted, reserved or sent.
 await needAiYes(db,auth.uid);
 const [isAdmin,weekly]=await Promise.all([isGenerationAdmin(db,auth),readWeeklySettings(db)]),c=costContext.getStore();
 if(c&&weekly.on)c.weekly=true;
 return {uid:auth.uid,isAdmin,day:new Date().toISOString().slice(0,10),...(weekly.on?{weekly,monthCapMicroUsd:weekly.monthCapMicroUsd,paidByAdmin:uid=>isAdminAccount(db,uid)}:{})};
}
// The teacher whose class it is may be a super admin, who has no limit, when a learner of theirs starts something.
export async function isAdminAccount(db,uid) {
 try {const user=await getAuth().getUser(uid);return await isGenerationAdmin(db,{uid,token:{email:user.email,email_verified:user.emailVerified}});}
 catch {return false;}
}
// Call after all other transaction reads and after idempotency checks, before any writes.
// A rejected budget/job reservation rolls this back with the same transaction.
// `job` and `size` (seconds or characters) say what the job costs (weekly-estimates.js). `finish`, `resume` and `later` are holdWeek's.
export async function chargeFeature(tx,db,context,feature,{job,size,finish=false,resume=false,later=''}={}) {
 const policy=db.doc('aiAllowances/'+context.uid),usage=db.doc('aiFeatureUsage/'+context.uid+'/days/'+context.day);
 const p=await tx.get(policy),u=await tx.get(usage),r=await tx.get(db.doc('aiFeatureReleases/settings'));
 checkFeatureRelease(feature,r.get('states')??{},p.get('testingAccess')??[],context.isAdmin);
 const limit=effectiveLimit(feature,p.get('limits')??{},context.isAdmin),counts=u.get('counts')??{},used=counts[feature]??0;
 if(!Number.isSafeInteger(used)||used<0)throw new HttpsError('internal','We couldn’t check your AI usage. Contact support.');
 // The weekly allowance takes the place of the daily counts. Zero still turns a feature off, and a learner keeps
 // their own daily count: the week they use is their teacher's.
 const weekly=context.weekly?.on&&!context.isAdmin&&!OUTSIDE_THE_WEEK.has(feature),week=weekly?await readWeek(tx,db,{context,feature,job,size,policy:p}):null;
 // The same job in the month's limit for all teachers together, unless it keeps back its own money there.
 if(week)week.month=await readMonth(tx,db,context,week.job);
 if(limit===0)throw new HttpsError('resource-exhausted',catalog.get(feature).label+' are disabled for your account. Contact your administrator.');
 if((!week||week.payer.learner)&&limit!==null&&used>=limit)throw new HttpsError('resource-exhausted',week?.payer.learner?'You’ve done all of today’s speaking practice. You can do more tomorrow.':catalog.get(feature).label+': you have used your '+limit+' daily uses. Your work is still here. You can use it again after 00:00 UTC, or ask your administrator for more.');
 if(weekly&&!finish&&Object.entries(counts).reduce((sum,[id,n])=>sum+(!UNASKED.has(id)&&Number.isSafeInteger(n)?n:0),0)>=DAILY_JOBS)throw new HttpsError('resource-exhausted','You’ve started a lot of AI jobs today, so we’ve stopped here. You can start more tomorrow. All your work is safe.');
 if(week)holdWeek(tx,db,week,{context,feature,finish,resume,later});
 selectCostFeature(feature,context.uid);
 tx.set(usage,{counts:{[feature]:used+1},day:context.day,updatedAt:Date.now()},{merge:true});
}
// Work that stopped part way and carries on. The daily count was taken when it began, so today it takes nothing more;
// the weekly allowance gave its part back when it stopped, so it is held again.
export async function resumeFeature(tx,db,context,feature,options={}) {
 if(context.weekly?.on&&!context.isAdmin)return chargeFeature(tx,db,context,feature,{...options,resume:true});
 selectCostFeature(feature,context.uid);
}
export async function reserveFeature(db,auth,feature,options) {
 const context=await usageContext(db,auth);
 await db.runTransaction(tx=>chargeFeature(tx,db,context,feature,options));
 return context;
}
