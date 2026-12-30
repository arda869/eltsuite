import { countBefore, monthIsOut, monthUse, nextMonth } from './month-budget.js';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { AI_FEATURES, isAdminAccount, validateLimits } from './feature-usage.js';
import { isGenerationAdmin } from './allowance.js';
import { MONTHLY_LIMIT_MICRO_USD, WEEKLY_MONTHLY_LIMIT_MICRO_USD, PRICE_REVIEW_AFTER } from './budget.js';
import { validateReleases, validateTestingAccess } from './feature-release.js';
import { MAX_WEEKLY_MICRO_USD, START_WEEKLY_MICRO_USD, WEEKLY_PLANS, amountFor, kindsOf, lookBack, onRef, shownPercent, shownRef, planOf, readWeeklySettings, weekEnd, weekId, weeklySettings, weeklySettingsRef } from './weekly.js';
import { JOB_RATES } from './weekly-estimates.js';
import { closingSoon } from './models.js';
import { LIVE_ROUTING_DOCUMENT } from './live-routing.js';
const money=(n,most=MAX_WEEKLY_MICRO_USD)=>Number.isSafeInteger(n)&&n>=0&&n<=most;
export function validateWeek({on,plans,version,monthCapMicroUsd}={}){
 if(typeof on!=='boolean'||!plans||typeof plans!=='object'||Object.keys(plans).length!==WEEKLY_PLANS.length||WEEKLY_PLANS.some(plan=>!money(plans[plan])))throw new HttpsError('invalid-argument','Give each plan an amount from $0 to $1,000 a week.');
 if(!Number.isSafeInteger(version)||version<0)throw new HttpsError('invalid-argument','Reload the weekly allowance before saving.');
 if(monthCapMicroUsd!==undefined&&!money(monthCapMicroUsd))throw new HttpsError('invalid-argument','Give the limit for all teachers together as an amount from $0 to $1,000 a month.');
 return {on,plans:Object.fromEntries(WEEKLY_PLANS.map(plan=>[plan,plans[plan]]))};
}
// Turning the week on raises the cap for all teachers together, in the same write; turning it off puts back the one that
// stood before. In between, a super admin can change it.
export const capAfter=(now,on,typed)=>!on?undefined:!now.on?WEEKLY_MONTHLY_LIMIT_MICRO_USD:typed??now.monthCapMicroUsd;
// Three things teachers make, for saying what an amount is worth.
const worth={task:JOB_RATES.taskMake.base,picture:JOB_RATES.picture.base,plan:JOB_RATES.lessonPlan.base};
async function weekSettings(db){
 const settings=await readWeeklySettings(db),[used,routing]=await Promise.all([monthUse(db,settings.on),db.doc(LIVE_ROUTING_DOCUMENT).get()]);
 return {...settings,worth,startMicroUsd:START_WEEKLY_MICRO_USD,capBeforeMicroUsd:MONTHLY_LIMIT_MICRO_USD,capOnMicroUsd:WEEKLY_MONTHLY_LIMIT_MICRO_USD,monthUsedMicroUsd:used.all,sharedUsedMicroUsd:used.shared,monthOut:monthIsOut(settings.monthCapMicroUsd-used.all),monthStartsAgainAt:nextMonth(),pricesGoodUntil:PRICE_REVIEW_AFTER,modelsClosing:closingSoon(routing.get('routes')??{})};
}
export const adminAiUsage=onCall({region:'us-central1',maxInstances:2,timeoutSeconds:60},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Sign in with your own super-admin account.');
 const db=getFirestore();
 if(!await isGenerationAdmin(db,req.auth))throw new HttpsError('permission-denied','Only verified super admins can manage AI allowances.');
 const {uid,action,limits,version,testingAccess,states,weeklyMicroUsd}=req.data??{};
 const releaseRef=db.doc('aiFeatureReleases/settings');
 if(action==='releaseGet'||action==='releaseSave'){
  if(action==='releaseSave'){
   validateReleases(states);
   if(!Number.isSafeInteger(version)||version<0)throw new HttpsError('invalid-argument','Reload feature states before saving.');
   await db.runTransaction(async tx=>{const p=await tx.get(releaseRef);if((p.get('version')??0)!==version)throw new HttpsError('aborted','Another admin changed the feature states. Reload before saving.');tx.set(releaseRef,{states,version:version+1,updatedBy:req.auth.uid,updatedAt:Date.now()});});
  }
  const p=await releaseRef.get();return {features:AI_FEATURES,states:p.get('states')??{},version:p.get('version')??0};
 }
 if(action==='weekGet')return weekSettings(db);
 if(action==='weekLookBack')return lookBack(db);
 if(action==='weekSave'){
  const next=validateWeek(req.data),ref=weeklySettingsRef(db);
  // What had no monthly budget until now starts from what it has already cost this month.
  const before=next.on&&!(await readWeeklySettings(db)).on?await countBefore(db,isAdminAccount):null;
  await db.runTransaction(async tx=>{const p=await tx.get(ref),now=weeklySettings(p.data());if(now.version!==req.data.version)throw new HttpsError('aborted','Another super admin changed the weekly allowance. Reload it before saving.');const cap=capAfter(now,next.on,req.data.monthCapMicroUsd),saved={...next,...(cap===undefined?{}:{monthCapMicroUsd:cap}),version:now.version+1,updatedBy:req.auth.uid,updatedAt:Date.now()};tx.set(ref,saved);if(before&&!now.on)tx.set(before.ref,before.record);tx.set(onRef(db),{on:saved.on});tx.create(db.collection('aiWeeklySettingsAudit').doc(),saved);});
  return weekSettings(db);
 }
 if(typeof uid!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid))throw new HttpsError('invalid-argument','Choose a user.');
 let account;try{account=await getAuth().getUser(uid);}catch{throw new HttpsError('not-found','We couldn’t find this account. It may have been deleted.');}
 const isAdmin=await isGenerationAdmin(db,{uid,token:{email:account.email,email_verified:account.emailVerified}});
 const ref=db.doc('aiAllowances/'+uid),day=new Date().toISOString().slice(0,10);
 if(action==='save'){
  if(isAdmin)throw new HttpsError('failed-precondition','Super admins always have unlimited AI use.');
  validateLimits(limits);
  if(weeklyMicroUsd!==undefined&&weeklyMicroUsd!==null&&!money(weeklyMicroUsd))throw new HttpsError('invalid-argument','Give an amount from $0 to $1,000 a week, or use the plan’s.');
  if(testingAccess!==undefined)validateTestingAccess(testingAccess);
  if(!Number.isSafeInteger(version)||version<0)throw new HttpsError('invalid-argument','Reload this user’s allowances before saving.');
  await db.runTransaction(async tx=>{const p=await tx.get(ref);if((p.get('version')??0)!==version)throw new HttpsError('aborted','Another admin changed these allowances. Reload the user before saving.');const own=weeklyMicroUsd===undefined?p.get('weeklyMicroUsd')??null:weeklyMicroUsd;tx.set(ref,{limits,testingAccess:testingAccess??p.get('testingAccess')??[],...(own===null?{}:{weeklyMicroUsd:own}),version:version+1,updatedBy:req.auth.uid,updatedAt:Date.now()});});
 }else if(action!=='get')throw new HttpsError('invalid-argument','Choose an allowance action.');
 const [p,u,owner,settings,use]=await Promise.all([ref.get(),db.doc('aiFeatureUsage/'+uid+'/days/'+day).get(),db.doc('accounts/'+uid).get(),readWeeklySettings(db),db.doc('aiWeeks/'+uid+'/weeks/'+weekId()).get()]);
 const amount=amountFor(settings,owner.data(),p.get('weeklyMicroUsd'));
 // A changed amount shows on the teacher's own page at once, not at their next job.
 if(action==='save'&&settings.on)await shownRef(db,uid).set({week:weekId(),percent:shownPercent((use.get('usedMicroUsd')??0)+(use.get('heldMicroUsd')??0),amount)});
 return {features:AI_FEATURES,limits:p.get('limits')??{},testingAccess:p.get('testingAccess')??[],version:p.get('version')??0,counts:u.get('counts')??{},day,isAdmin,
  week:{on:settings.on,worth,plan:planOf(owner.data()),planMicroUsd:settings.plans[planOf(owner.data())],ownMicroUsd:p.get('weeklyMicroUsd')??null,amountMicroUsd:amount,usedMicroUsd:use.get('usedMicroUsd')??0,heldMicroUsd:use.get('heldMicroUsd')??0,kinds:kindsOf(use.get('jobs')),startsAgainAt:weekEnd()}};
});
