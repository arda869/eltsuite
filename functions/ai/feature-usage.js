import {selectCostFeature} from '../costs/context.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { isGenerationAdmin } from './allowance.js';
import { AI_FEATURES as ALL_AI_FEATURES, RETIRED_AI_FEATURES } from './features.js';
import { checkFeatureRelease } from './feature-release.js';
import { needAiYes } from './permission.js';
// Administrative checks have their own cap and never become teacher allowances.
export const AI_FEATURES = ALL_AI_FEATURES.filter(feature => !feature.internal);
const catalog=new Map(AI_FEATURES.map(f=>[f.id,f]));
const retired=new Set(RETIRED_AI_FEATURES.map(f=>f.id));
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
 return {uid:auth.uid,isAdmin:await isGenerationAdmin(db,auth),day:new Date().toISOString().slice(0,10)};
}
// Call after all other transaction reads and after idempotency checks, before any writes.
// A rejected budget/job reservation rolls this count back with the same transaction.
export async function chargeFeature(tx,db,context,feature) {
 const policy=db.doc('aiAllowances/'+context.uid),usage=db.doc('aiFeatureUsage/'+context.uid+'/days/'+context.day);
 const p=await tx.get(policy),u=await tx.get(usage),r=await tx.get(db.doc('aiFeatureReleases/settings'));
 checkFeatureRelease(feature,r.get('states')??{},p.get('testingAccess')??[],context.isAdmin);
 const limit=effectiveLimit(feature,p.get('limits')??{},context.isAdmin),used=u.get('counts.'+feature)??0;
 if(!Number.isSafeInteger(used)||used<0)throw new HttpsError('internal','We couldn’t check your AI usage. Contact support.');
 if(limit!==null&&used>=limit)throw new HttpsError('resource-exhausted',limit===0?catalog.get(feature).label+' are disabled for your account. Contact your administrator.':catalog.get(feature).label+': you have used your '+limit+' daily uses. Your work is still here. You can use it again after 00:00 UTC, or ask your administrator for more.');
 selectCostFeature(feature,context.uid);
 tx.set(usage,{counts:{[feature]:used+1},day:context.day,updatedAt:Date.now()},{merge:true});
}
export async function reserveFeature(db,auth,feature) {
 const context=await usageContext(db,auth);
 await db.runTransaction(tx=>chargeFeature(tx,db,context,feature));
 return context;
}
