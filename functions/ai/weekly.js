// One allowance of AI for each teacher, each week. The server holds it as money (millionths of a dollar); teachers
// only ever see a percentage. A job is held against the week when it starts, in the same transaction that starts it,
// and settled when it ends: the calculated cost, never more than was held. A job with no result takes nothing.
import {getFirestore} from 'firebase-admin/firestore';
import {randomUUID,createHash} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {costContext} from '../costs/context.js';
import {MONTHLY_LIMIT_MICRO_USD} from './budget.js';
import {SHARED_BUDGET,holdMonth,monthDetails,monthIsOut,monthOutWords,monthUse,nextMonth,realCost} from './month-budget.js';
import {hasTeacher} from '../orgs/no-teacher.js';
import {AI_JOBS,FEATURE_JOB,JOB_RATES,estimateMicroUsd} from './weekly-estimates.js';
import { coversNow } from '../learning/cover-rules.js';

// Where every plan starts: about US$5 a month (5 × 12 ÷ 52). The one place this figure is written.
export const START_WEEKLY_MICRO_USD=1_150_000;
// Every plan there is or will be: 'ai' and 'video' are the plans sold with AI.
export const WEEKLY_PLANS=['free','teacher','ai','video','school'];
export const MAX_WEEKLY_MICRO_USD=1_000_000_000;
// A plain stop on a runaway page or a loop: every feature together. Nobody teaching gets near it.
export const DAILY_JOBS=500;
const DAY=86400000,SETTINGS='aiWeeklySettings/control';
// Longer than any function may run; a video scene is made elsewhere and is asked about for a day.
const LOST_AFTER=2*3600000,LOST_VIDEO_AFTER=26*3600000;
const whole=(n,most)=>Number.isSafeInteger(n)&&n>=0&&n<=most;

/** The Monday, 00:00 UTC, that a moment's week began. The same for everybody, so nothing in a profile can move it. */
export function weekStart(now=Date.now()){const day=Math.floor(now/DAY);return (day-(day+3)%7)*DAY;}
export const weekId=(now=Date.now())=>new Date(weekStart(now)).toISOString().slice(0,10);
export const weekEnd=(now=Date.now())=>weekStart(now)+7*DAY;

export function weeklySettings(data){
 const plans=Object.fromEntries(WEEKLY_PLANS.map(plan=>[plan,whole(data?.plans?.[plan],MAX_WEEKLY_MICRO_USD)?data.plans[plan]:START_WEEKLY_MICRO_USD]));
 // The cap for all teachers together is part of the same record, so it changes in the same write as the switch. Off, it
 // is always the one that stood before.
 const on=data?.on===true,monthCapMicroUsd=on&&whole(data.monthCapMicroUsd,MAX_WEEKLY_MICRO_USD)?data.monthCapMicroUsd:MONTHLY_LIMIT_MICRO_USD;
 return {on,plans,monthCapMicroUsd,version:whole(data?.version,Number.MAX_SAFE_INTEGER)?data.version:0};
}
export const readWeeklySettings=async db=>weeklySettings((await db.doc(SETTINGS).get()).data?.());
export const weeklySettingsRef=db=>db.doc(SETTINGS);
export const planOf=account=>account?.org?'school':WEEKLY_PLANS.includes(account?.plan)?account.plan:'free';
/** The week's amount for one teacher: their own if they have one, otherwise their plan's. */
export const amountFor=(settings,account,own)=>whole(own,MAX_WEEKLY_MICRO_USD)?own:settings.plans[planOf(account)];

const weekRef=(db,uid,week)=>db.doc(`aiWeeks/${uid}/weeks/${week}`);
// The one small number each teacher's own page reads: how much of this week has gone, as a whole percentage. No money.
export const shownRef=(db,uid)=>db.doc('aiWeekUse/'+uid);
export const shownPercent=(micro,amount)=>amount>0?micro>0&&micro*100<amount?1:Math.min(100,Math.floor(micro/amount*100)):100;
// Whether the week is on, for the browser: the settings themselves are in money, so only this much of them is open.
export const onRef=db=>db.doc('publicSettings/aiWeek');
const count=(snap,field)=>{const n=snap.get(field)??0;if(!Number.isSafeInteger(n)||n<0)throw new HttpsError('internal','We couldn’t check your AI use. Contact support.');return n;};

// ------------------------------------------------------------------ whose week

// A learner's speaking belongs to the class's teacher. So does what a co-teacher makes for the class. A teacher who
// is only a member of a class (a training class) uses their own week, whatever class a request names.
const LEARNERS_JOBS=new Set(['speakingPractice','speakingFeedback']);
export async function payerOf(db,{uid,classId='',feature}){
 if(typeof classId!=='string'||!/^[\w-]{1,128}$/.test(classId))return {uid,own:true};
 const cls=await db.doc(`classes/${classId}`).get(),owner=cls.exists?cls.get('teacherId'):null;
 // Nobody has the class now, so there is no week a learner's speaking could come from. A co-teacher uses their own.
 if(cls.exists&&!hasTeacher(cls.data())){
  if(LEARNERS_JOBS.has(feature)&&(await db.doc(`classes/${classId}/members/${uid}`).get()).exists)throw new HttpsError('failed-precondition','Your class has no teacher now, so AI help is off. Your work is safe. It starts again when you have a new teacher.');
  return {uid,own:true};
 }
 if(!owner||owner===uid)return {uid,own:true};
 if((cls.get(`coTeachers.${uid}.role`)==='co'||coversNow(cls.data(),uid)))return {uid:owner,own:false};
 if(LEARNERS_JOBS.has(feature)&&(await db.doc(`classes/${classId}/members/${uid}`).get()).exists)return {uid:owner,own:false,learner:true};
 return {uid,own:true};
}

// ------------------------------------------------------------------ holding

export const startsAgainWords='Starts again on Monday.';
const LEARNER_WORDS='Your teacher’s AI help has run out for this week. Your work is safe. Your teacher can tell you what to do next.';
function refusal({payer,left,amount,micro}){
 const details={weekly:true,startsAgainAt:weekEnd()};
 if(payer.learner)return new HttpsError('resource-exhausted',LEARNER_WORDS,{...details,learner:true});
 if(!payer.own)return new HttpsError('resource-exhausted','This class’s AI has been used up for this week. It comes from the class owner’s allowance. Starts again on Monday. All your work is safe.',details);
 if(!amount)return new HttpsError('resource-exhausted','Your plan doesn’t include making things with AI. Everything else in ELT Suite works, and what you’ve made is still here.',details);
 if(micro>amount)return new HttpsError('resource-exhausted','This is more than a whole week’s AI. Choose something shorter or smaller. All your work is safe.',details);
 if(left>0)return new HttpsError('resource-exhausted',`There isn’t enough of this week’s AI left for this. It needs about ${percentOf(micro,amount)}%, and you have ${Math.floor(left/amount*100)<1?'less than 1':Math.floor(left/amount*100)}% left. ${startsAgainWords} All your work is safe.`,details);
 return new HttpsError('resource-exhausted',`You’ve used all of this week’s AI. ${startsAgainWords} All your work is safe, and everything that doesn’t use AI still works.`,details);
}
/** Never less than what is held, so the number shown is the most a job can take. */
export const percentOf=(micro,amount)=>amount>0?Math.ceil(micro/amount*100-1e-9):100;

/** Reads everything the hold needs. All of a transaction's reads come before its writes, so holding is in two parts. */
export async function readWeek(tx,db,{context,feature,job,size,policy}){
 const payer=await payerOf(db,{uid:context.uid,classId:costContext.getStore()?.classId,feature});
 if(!payer.own&&await context.paidByAdmin?.(payer.uid))return null;
 const now=Date.now(),week=weekId(now),ref=weekRef(db,payer.uid,week);
 const [account,use,own]=await Promise.all([tx.get(db.doc('accounts/'+payer.uid)),tx.get(ref),payer.own?policy:tx.get(db.doc('aiAllowances/'+payer.uid))]);
 const amount=amountFor(context.weekly,account.data?.(),own.get('weeklyMicroUsd')),used=count(use,'usedMicroUsd'),held=count(use,'heldMicroUsd');
 const name=job??FEATURE_JOB[feature];
 return {payer,now,week,ref,amount,used,held,left:Math.max(0,amount-used-held),job:name,micro:estimateMicroUsd(name,size)};
}
/** The ledger's name for the calls one operation makes for one feature (costs/ledger.js). */
export const generationOf=(operationId,feature)=>createHash('sha256').update(operationId+':'+feature).digest('hex');
/**
 * Holds a job against the week. `finish`: it belongs to something already running (feedback on a conversation, a
 * picture that comes with a task), so it is never refused; it takes no more than there is left. `resume`: it carries
 * on work that stopped before, so what that cost counts too, still within one job's estimate. `later`: another function does the work, under this
 * operation's name, and settles it (settleGeneration).
 */
export function holdWeek(tx,db,read,{context,feature,finish=false,resume=false,later=''}){
 const {payer,now,week,ref,amount,used,held,left,job,micro:estimate}=read;
 const micro=finish?Math.min(estimate,left):estimate;
 if(micro>left)throw refusal(read);
 // The month's limit follows the same rule: what belongs to something already running is counted, never refused.
 if(read.month&&!finish&&monthIsOut(read.month.left,estimate))throw new HttpsError('resource-exhausted',monthOutWords(payer.learner),{...monthDetails(),...(payer.learner?{learner:true}:{})});
 const c=costContext.getStore(),id=randomUUID();
 const operation=later||c?.operationId,generationId=operation?generationOf(operation,feature):null;
 tx.set(ref,{week,usedMicroUsd:used,heldMicroUsd:held+micro,updatedAt:now},{merge:true});
 tx.set(shownRef(db,payer.uid),{week,percent:shownPercent(used+held+micro,amount)});
 if(read.month)holdMonth(tx,read.month,estimate);
 tx.set(db.doc('aiWeekHolds/'+id),{uid:payer.uid,amountMicroUsd:amount,actorUid:context.uid,week,feature,job,microUsd:micro,generationId,...(read.month?{month:read.month.month,monthMicroUsd:estimate}:{}),since:resume?0:now,status:'held',createdAt:now,lostAt:now+(job==='videoScene'?LOST_VIDEO_AFTER:LOST_AFTER)});
 if(!later)c?.holds?.push({id,generationId});
}

// ------------------------------------------------------------------ settling

// What the provider calls behind a job that worked really cost. A failed call inside it is ours, not the teacher's.
function costOf(all,hold){
 if(!hold.generationId)return hold.microUsd;
 const calls=all.filter(a=>a.status==='success'&&a.startedAt>=hold.since);
 // Some services don't say what a call used. Then it takes what we said it would.
 return calls.some(a=>!Number.isSafeInteger(a.costMicroUsd))?hold.microUsd:calls.reduce((sum,a)=>sum+a.costMicroUsd,0);
}
/** Ends a hold, once: `ok` takes the cost (never more than was held); otherwise it all goes back. It is put in the
 *  week the job began, so one that runs past Sunday night never touches the new week. */
export async function settleHold(db,id,ok){
 const ref=db.doc('aiWeekHolds/'+id),before=await ref.get();
 if(!before.exists||before.get('status')!=='held')return false;
 const held=before.data(),calls=held.generationId?(await db.collection('aiCostAttempts').where('generationId','==',held.generationId).get()).docs.map(d=>d.data()):[];
 const cost=ok?Math.min(held.microUsd,costOf(calls,held)):0;
 // The month counts all of what it cost us: over the estimate, and for a job that came to nothing.
 const real=!held.monthMicroUsd?0:held.generationId?realCost(calls.filter(a=>a.startedAt>=held.createdAt),held.monthMicroUsd):held.monthMicroUsd;
 return db.runTransaction(async tx=>{
  const hold=await tx.get(ref);if(!hold.exists||hold.get('status')!=='held')return false;
  const week=weekRef(db,hold.get('uid'),hold.get('week')),shown=shownRef(db,hold.get('uid')),[use,now]=await Promise.all([tx.get(week),tx.get(shown)]),shared=hold.get('monthMicroUsd')?await tx.get(db.doc(`${SHARED_BUDGET}/${hold.get('month')}`)):null,jobs=use.get('jobs')??{},job=hold.get('job');
  const used=count(use,'usedMicroUsd')+cost,held=Math.max(0,count(use,'heldMicroUsd')-hold.get('microUsd'));
  // A job from last week that ends now changes last week only.
  if(now.get('week')===hold.get('week')&&Number.isSafeInteger(hold.get('amountMicroUsd')))tx.set(shown,{week:hold.get('week'),percent:shownPercent(used+held,hold.get('amountMicroUsd'))});
  tx.set(week,{usedMicroUsd:used,heldMicroUsd:held,updatedAt:Date.now(),...(cost?{jobs:{[job]:(jobs[job]??0)+cost}}:{})},{merge:true});
  if(shared?.exists)tx.update(shared.ref,{committedMicroUsd:Math.max(0,count(shared,'committedMicroUsd')-hold.get('monthMicroUsd')+real)});
  tx.update(ref,{status:ok?'settled':'released',chargedMicroUsd:cost,endedAt:Date.now()});
  return true;
 });
}
/** At the end of a request: everything it held, except what is still being made elsewhere. A fault here never spoils
 *  the teacher's result: the hold is let go later, as a lost job's. */
export async function settleContext(c,ok){
 for(const hold of c?.holds??[])if(!c.deferred.has(hold.generationId))await settleHold(c.db??getFirestore(),hold.id,ok).catch(()=>console.error('ai_week_settlement_failed'));
}
/** The end of something made elsewhere (a conversation, a video scene). */
export async function settleGeneration(db,generationId,ok){
 if(!generationId)return;
 const holds=await db.collection('aiWeekHolds').where('generationId','==',generationId).get();
 for(const hold of holds.docs)if(hold.get('status')==='held')await settleHold(db,hold.id,ok);
}
/** What each job took is in the week's own record, so the holds of finished jobs go after a while. */
export async function tidyHolds(db,{now=Date.now(),days=60,most=400}={}){
 const old=await db.collection('aiWeekHolds').where('endedAt','<',now-days*DAY).limit(most).get(),batch=db.batch();
 for(const hold of old.docs)batch.delete(hold.ref);
 await batch.commit();return old.size;
}
/** Jobs that never came back give their part of the week back. */
export async function releaseLost(db,{uid,now=Date.now()}={}){
 let q=db.collection('aiWeekHolds').where('status','==','held');if(uid)q=q.where('uid','==',uid);
 const held=await q.limit(500).get();let n=0;
 for(const hold of held.docs)if(hold.get('lostAt')<=now&&await settleHold(db,hold.id,false))n++;
 return n;
}

// ------------------------------------------------------------------ what people see

const share=(micro,amount)=>amount>0?micro/amount*100:0;
/** What used a week, by kind, in money: for super admins only. */
export function kindsOf(jobs={}){
 const kinds={};
 for(const [job,micro] of Object.entries(jobs)){const kind=AI_JOBS[job]?.kind??'Other things';kinds[kind]=(kinds[kind]??0)+micro;}
 return Object.entries(kinds).sort((a,b)=>b[1]-a[1]).map(([kind,microUsd])=>({kind,microUsd}));
}
/** What a teacher's AI buttons need. Percentages only: no money leaves the server here. */
export async function weekView(db,uid,{isAdmin=false,settings,classId='',now=Date.now()}={}){
 settings??=await readWeeklySettings(db);
 if(!settings.on)return {on:false};
 if(isAdmin)return {on:true,noLimit:true};
 const payer=await payerOf(db,{uid,classId,feature:''});
 const [account,own,use,month]=await Promise.all([db.doc('accounts/'+payer.uid).get(),db.doc('aiAllowances/'+payer.uid).get(),weekRef(db,payer.uid,weekId(now)).get(),monthUse(db,true,new Date(now).toISOString().slice(0,7))]);
 const amount=amountFor(settings,account.data(),own.get('weeklyMicroUsd')),used=(use.get('usedMicroUsd')??0)+(use.get('heldMicroUsd')??0);
 return {on:true,noLimit:false,none:amount===0,shared:!payer.own,startsAgainAt:weekEnd(now),...(monthIsOut(settings.monthCapMicroUsd-month.all)?{monthOut:true,monthStartsAgainAt:nextMonth(now)}:{}),usedPercent:amount?Math.min(100,share(used,amount)):100,
  jobs:Object.fromEntries(Object.entries(JOB_RATES).map(([job,r])=>[job,[share(r.base,amount),share(r.unit,amount)]]))};
}
/** For the owner, before the switch goes on: how the last full weeks would have gone, from what was really spent. */
export async function lookBack(db,{now=Date.now(),weeks=4,most=40000}={}){
 const settings=await readWeeklySettings(db),end=weekStart(now),start=end-weeks*7*DAY,spent=new Map(),counted=new Set(Object.values(AI_JOBS).map(j=>j.feature));
 let cursor,read=0,unknown=0;
 for(;;){
  let q=db.collection('aiCostAttempts').where('startedAt','>=',start).where('startedAt','<',end).orderBy('startedAt').select('startedAt','teacherUid','feature','costMicroUsd','status').limit(2000);
  if(cursor)q=q.startAfter(cursor);
  const page=await q.get();
  for(const d of page.docs){const a=d.data();
   if(!a.teacherUid||!counted.has(a.feature)||a.status!=='success')continue;
   if(!Number.isSafeInteger(a.costMicroUsd)){unknown++;continue;}
   const key=weekId(a.startedAt),teachers=spent.get(key)??spent.set(key,new Map()).get(key);
   teachers.set(a.teacherUid,(teachers.get(a.teacherUid)??0)+a.costMicroUsd);}
  read+=page.size;cursor=page.docs.at(-1);
  if(page.size<2000||read>=most)break;
 }
 const uids=[...new Set([...spent.values()].flatMap(t=>[...t.keys()]))],amounts=new Map();
 for(let i=0;i<uids.length;i+=100){
  const batch=uids.slice(i,i+100),docs=await db.getAll(...batch.flatMap(uid=>[db.doc('accounts/'+uid),db.doc('aiAllowances/'+uid)]));
  batch.forEach((uid,n)=>amounts.set(uid,amountFor(settings,docs[n*2].data(),docs[n*2+1].get('weeklyMicroUsd'))));
 }
 return {complete:read<most,unknown,weeks:Array.from({length:weeks},(_,i)=>{
  const week=weekId(start+i*7*DAY),rows=[...(spent.get(week)??new Map())].map(([uid,micro])=>({micro,amount:amounts.get(uid)})).sort((a,b)=>a.micro-b.micro);
  return {week,teachers:rows.length,over:rows.filter(r=>r.micro>r.amount).length,highestMicroUsd:rows.at(-1)?.micro??0,typicalMicroUsd:rows.length?rows[Math.floor((rows.length-1)/2)].micro:0};
 })};
}
