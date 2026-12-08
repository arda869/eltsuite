import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
for(const flag of ['false','true']){
  test('media endpoints explicitly remove legacy secret bindings when discovery flag is '+flag,()=>{
    const source="import {videoStudio,refreshVideoJobs} from './functions/video/index.js'; import {recordingSong} from './functions/songs/index.js'; console.log(JSON.stringify([videoStudio,refreshVideoJobs,recordingSong].map(fn=>fn.__endpoint.secretEnvironmentVariables)));";
    const result=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',source],{cwd:new URL('../',import.meta.url),env:{...process.env,VIDEO_AI_ENABLED:flag},encoding:'utf8'}));
    // An omitted field preserves old deployed bindings. Only [] removes them.
    assert.deepEqual(result, [[], [], []]);
  });
}

