import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
for(const enabled of [false,true])test(`deployment discovers Sketch Engine only when configured: ${enabled}`,()=>{
 const script=`import {declaredParams} from 'firebase-functions/params'; const {appliedLinguistics,appliedLinguisticsAnalysis}=await import('./index.js'); console.log(JSON.stringify({names:declaredParams.map(p=>p.name),corpus:appliedLinguistics.__endpoint.secretEnvironmentVariables,analysis:appliedLinguisticsAnalysis.__endpoint.secretEnvironmentVariables}));`;
 const result=spawnSync(process.execPath,['--input-type=module','-e',script],{cwd:new URL('.',import.meta.url),env:{...process.env,ELT_CORPUS_CONNECTED:String(enabled)},encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);const manifest=JSON.parse(result.stdout.trim());assert.equal(manifest.names.includes('SKETCH_ENGINE_API_KEY'),enabled);assert.equal(manifest.names.includes('OPENAI_API_KEY'),false);
 assert.deepEqual(manifest.corpus,enabled?[{key:'SKETCH_ENGINE_API_KEY'}]:[]);
 assert.ok(Object.hasOwn(manifest,'analysis'));assert.deepEqual(manifest.analysis,[]);
});
