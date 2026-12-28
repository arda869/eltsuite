import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {AI_ACTIONS} from '../ai/models.js';
export const costContext=new AsyncLocalStorage();
const actions=new Set([...AI_ACTIONS.map(action=>action.id),'aiRoutingCheck','video_rendering']);
const efforts=new Set(['none','minimal','low','medium','high','xhigh','max']);
export const COST_USAGE_FLAGS=new Set(['model_changed','usage_unavailable','usage_invalid','usage_partial','cost_unpriced','estimated_cost','provider_error','reasoning_observed','reasoning_invalid','binary_usage_unavailable','usage_incomplete_split']);
// Only enum-like operational data enters the ledger. Never copy request bodies,
// instructions, voice directions, keys or arbitrary provider error metadata.
export function safeCostMetadata(metadata={}) {
 return {action:actions.has(metadata?.action)?metadata.action:null,thinkingLevel:efforts.has(metadata?.thinkingLevel)?metadata.thinkingLevel:null};
}
export function safeUsageFlags(flags=[]) {return Array.isArray(flags)?[...new Set(flags.filter(flag=>COST_USAGE_FLAGS.has(flag)))]:[];}
export function safeModelId(value) {return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,179}$/.test(value)?value:'unknown';}
export function selectCostFeature(feature,uid) { const c=costContext.getStore();if(c){c.feature=feature;c.uid=uid;} }
export function newContext({uid,classId='',operationId=randomUUID(),feature=null,db}={}) {return {uid,classId,operationId,feature,db,generations:new Set(),deferred:new Set(),holds:[],failed:false};}
export function markCostFailure(){const c=costContext.getStore();if(c)c.failed=true;}
