import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { zipSync, strToU8 } from 'fflate';
import { deployedSourceLocator, verifySourceArchive, verifyLessonRuntime } from '../../scripts/verify-ai-routing-release.mjs';

const code = new Map([
  ['ai/provider.js', 'provider-code'],
  ['ai/material-guidance.js', 'guidance-code'],
  ['ai/guidance-boundary.js', 'boundary-code'],
  ['ai/pedagogy.js', 'pedagogy-code'],
  ['speaking/contract.js', 'speaking-code'],
]);
const expected = new Map([...code].map(([name, text]) => [name, createHash('sha256').update(text).digest('hex')]));
const entries = Object.fromEntries([...code].map(([name, text]) => [name, strToU8(text)]));

test('live lesson runtime verification rejects stale or unconfirmed timeouts', () => {
  assert.doesNotThrow(() => verifyLessonRuntime({ state: 'ACTIVE', serviceConfig: { timeoutSeconds: 960 } }));
  for (const fn of [undefined, { state: 'ACTIVE' }, { state: 'ACTIVE', serviceConfig: { timeoutSeconds: 540 } }, { state: 'DEPLOYING', serviceConfig: { timeoutSeconds: 960 } }])
    assert.throws(() => verifyLessonRuntime(fn), /960-second callable runtime/);
});

// Construct tiny USTAR fixtures in memory; the verifier never writes files.
function tarGzip(files) {
  const parts = [];
  for (const [name, data] of files) {
    const header = Buffer.alloc(512), body = Buffer.from(data);
    header.write(name, 0, 100);
    header.write('0000644\0', 100, 8);
    header.write('0000000\0', 108, 8);
    header.write('0000000\0', 116, 8);
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124, 12);
    header.write('00000000000\0', 136, 12);
    header.fill(32, 148, 156);
    header.write('0', 156, 1);
    header.write('ustar\0', 257, 6);
    header.write('00', 263, 2);
    const checksum = header.reduce((sum, value) => sum + value, 0);
    header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
    parts.push(header, body, Buffer.alloc((512 - body.length % 512) % 512));
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
}

test('deployed source hashes accept Firebase archive roots and ignore configuration entries', async () => {
  for (const prefix of ['', 'functions/', './', './functions/']) {
    const archive = Object.fromEntries(Object.entries(entries).map(([name, data]) => [prefix + name, data]));
    archive[prefix + '.env.lesson-lit'] = strToU8('configuration-must-not-be-compared-or-logged');
    assert.equal(await verifySourceArchive(zipSync(archive), expected), 5);
  }
});

test('deployed source hashes reject stale code, missing guidance and ambiguous archive copies', async () => {
  await assert.rejects(verifySourceArchive(zipSync({ ...entries, 'ai/provider.js': strToU8('old-code') }), expected), /differs from the tested file ai\/provider.js/);
  const missing = { ...entries };
  delete missing['ai/guidance-boundary.js'];
  await assert.rejects(verifySourceArchive(zipSync(missing), expected), /exactly one reviewed copy of ai\/guidance-boundary.js/);
  await assert.rejects(verifySourceArchive(zipSync({ ...entries, 'functions/ai/provider.js': entries['ai/provider.js'] }), expected), /exactly one reviewed copy of ai\/provider.js/);
  await assert.rejects(verifySourceArchive(strToU8('invalid archive'), expected), /verified safely/);
});

test('gzip TAR provenance archives support reviewed root prefixes without filesystem extraction', async () => {
  for (const prefix of ['', 'functions/', './', './functions/']) {
    const files = [...code].map(([name, text]) => [prefix + name, text]);
    files.push([prefix + '.env.lesson-lit', 'configuration-must-not-be-compared-or-logged']);
    assert.equal(await verifySourceArchive(tarGzip(files), expected), 5);
  }
});

test('gzip TAR verification rejects stale, missing, duplicated and oversized code', async () => {
  await assert.rejects(verifySourceArchive(tarGzip([...code].map(([name, text]) => [name, name === 'ai/provider.js' ? 'stale-code' : text])), expected), /differs from the tested file/);
  await assert.rejects(verifySourceArchive(tarGzip([...code].filter(([name]) => name !== 'ai/guidance-boundary.js')), expected), /exactly one reviewed copy/);
  await assert.rejects(verifySourceArchive(tarGzip([...code, ['ai/provider.js', 'provider-code']]), expected), /exactly one reviewed copy/);
  await assert.rejects(verifySourceArchive(tarGzip([...code].map(([name, text]) => [name, name === 'ai/provider.js' ? Buffer.alloc(2 * 1024 * 1024 + 1) : text])), expected), /read-only extraction limits/);
  await assert.rejects(verifySourceArchive(gzipSync(Buffer.from('not a tar archive')), expected), /verified safely/);
});

const activeFunction = () => ({
  name: 'projects/lesson-lit/locations/us-central1/functions/lessonAssistant',
  state: 'ACTIVE',
  buildConfig: {
    entryPoint: 'lessonAssistant',
    build: 'projects/lesson-lit/locations/us-central1/builds/build-id',
    sourceProvenance: { resolvedStorageSource: { bucket: 'gcf-v2-sources-123-us-central1', object: 'function-source.zip', generation: '123456' } },
  },
  serviceConfig: { revision: 'lessonassistant-00001', allTrafficOnLatestRevision: true },
});

test('deployed provenance pins the successful build, serving revision and immutable object generation', () => {
  assert.deepEqual(deployedSourceLocator(activeFunction()), {
    bucket: 'gcf-v2-sources-123-us-central1', object: 'function-source.zip', generation: '123456',
    revision: 'lessonassistant-00001', build: 'projects/lesson-lit/locations/us-central1/builds/build-id',
  });
});

test('deployment verification rejects incomplete state, traffic, build and source provenance', () => {
  const mutations = [
    fn => { fn.state = 'DEPLOYING'; },
    fn => { fn.serviceConfig.allTrafficOnLatestRevision = false; },
    fn => { delete fn.serviceConfig.allTrafficOnLatestRevision; },
    fn => { delete fn.serviceConfig.revision; },
    fn => { fn.buildConfig.entryPoint = 'anotherFunction'; },
    fn => { delete fn.buildConfig.build; },
    fn => { delete fn.buildConfig.sourceProvenance; },
    fn => { delete fn.buildConfig.sourceProvenance.resolvedStorageSource.generation; },
    fn => { fn.buildConfig.sourceProvenance.resolvedStorageSource.generation = 'latest'; },
    fn => { fn.buildConfig.sourceProvenance.resolvedStorageSource.bucket = 'https://untrusted.example'; },
    fn => { fn.buildConfig.sourceProvenance.resolvedStorageSource.object = ''; },
  ];
  for (const mutate of mutations) {
    const fn = activeFunction();
    mutate(fn);
    assert.throws(() => deployedSourceLocator(fn));
  }
});
