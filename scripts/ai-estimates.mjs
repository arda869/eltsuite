// Works out the AI estimates again (functions/ai/weekly-estimates.js) from what jobs really cost. It only reads.
// Run it with the deploy key, as the other scripts here: node scripts/ai-estimates.mjs [days, 28 unless you say]
// For each job: how many worked, the middle cost, what three in four cost at most, and what we say now. A job with
// fewer than 20 is too few to go by. With the weekly allowance on, each job is known by its name; before that, only
// its feature is, so jobs that share a feature are counted together under the feature's name.
import { pathToFileURL } from 'node:url';
import { AI_JOBS, estimateMicroUsd, FEATURE_JOB } from '../functions/ai/weekly-estimates.js';

export const ENOUGH = 20;
const at = (sorted, part) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * part) - 1))];
/** `calls`: rows of aiCostAttempts. `holds`: rows of aiWeekHolds. Failed calls are ours, so they are left out. */
export function summarise(calls, holds = []) {
  const jobOf = new Map(holds.filter((h) => h.generationId && AI_JOBS[h.job]).map((h) => [h.generationId, h.job])), jobs = new Map();
  for (const c of calls) {
    if (c.status !== 'success' || !Object.hasOwn(FEATURE_JOB, c.feature)) continue;
    const one = jobs.get(c.generationId) ?? jobs.set(c.generationId, { name: jobOf.get(c.generationId) ?? 'feature ' + c.feature, micro: 0, known: true }).get(c.generationId);
    if (Number.isSafeInteger(c.costMicroUsd)) one.micro += c.costMicroUsd; else one.known = false;
  }
  const costs = {};
  for (const j of jobs.values()) if (j.known) (costs[j.name] ??= []).push(j.micro);
  return Object.entries(costs).map(([name, list]) => {
    list.sort((a, b) => a - b);
    const job = AI_JOBS[name];
    return { name, jobs: list.length, middle: at(list, 0.5), most: at(list, 0.75), now: job && !job.per ? estimateMicroUsd(name) : null, enough: list.length >= ENOUGH };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { initializeApp, applicationDefault } = await import('firebase-admin/app'), { getFirestore } = await import('firebase-admin/firestore');
  initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit' });
  const db = getFirestore(), days = Number(process.argv[2] ?? 28), since = Date.now() - days * 86400000, calls = [];
  if (!Number.isFinite(days) || days <= 0) throw Error('Say how many days, for example 28.');
  for (let last; ;) {
    let q = db.collection('aiCostAttempts').where('startedAt', '>=', since).orderBy('startedAt').select('generationId', 'feature', 'status', 'costMicroUsd', 'startedAt').limit(2000);
    if (last) q = q.startAfter(last);
    const page = await q.get(); calls.push(...page.docs.map((d) => d.data())); last = page.docs.at(-1);
    if (page.size < 2000) break;
  }
  const holds = (await db.collection('aiWeekHolds').where('createdAt', '>=', since).select('generationId', 'job').get()).docs.map((d) => d.data());
  const usd = (n) => (n === null ? '' : '$' + (n / 1e6).toFixed(4));
  console.log(`The last ${days} days: ${calls.length} calls.`);
  console.table(summarise(calls, holds).map((r) => ({ job: r.name, jobs: r.jobs, middle: usd(r.middle), 'three in four': usd(r.most), 'we say now': usd(r.now), '': r.enough ? '' : 'too few to go by' })));
  console.log('Jobs priced by the second or the character have no single figure. Put a new “three in four” figure in weekly-estimates.js by changing the sizes there.');
}
