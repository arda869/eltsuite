// When a game's picture is drawn at all: only while somebody can see it, and with less motion only when it is a new picture.
// Run with: node --test test/minigame-drawing.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export { whenSeen } from './src/minigames/seen.ts'; export { lookOf } from './src/minigames/three/lookOf.ts'; export * as T from 'three';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { whenSeen, lookOf, T } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('a game rests behind another tab and scrolled out of sight, and comes back when both are over', () => {
  const says = [], heard = new Set(); let scroll, left = false;
  globalThis.document = { hidden: false, addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f) }; globalThis.IntersectionObserver = class { constructor(f) { scroll = (on) => f([{ isIntersecting: on }]); } observe() {} disconnect() { left = true; } };
  const tab = (hidden) => { document.hidden = hidden; heard.forEach((f) => f()); }, stop = whenSeen({}, (v) => says.push(v));
  tab(true); scroll(false); tab(false); scroll(true); assert.deepEqual(says, [true, false, false, false, true]);
  stop(); assert.ok(left && !heard.size, 'nothing is listening any more');
});

test('a scene that stands still is the same picture, and every change is a new one', () => {
  const map = new T.Texture(), m = new T.MeshStandardMaterial({ map }), box = new T.Mesh(new T.BoxGeometry(), m), many = new T.InstancedMesh(new T.BoxGeometry(), m, 4), lamp = new T.PointLight(), hold = new T.Group(), scene = new T.Scene(); hold.add(box); scene.add(hold, many, lamp);
  let was = lookOf(scene, [1]); assert.equal(lookOf(scene, [1]), was); assert.notEqual(lookOf(scene, [2]), was, 'the frame moved');
  for (const [what, change] of Object.entries({ 'it moves': () => { box.position.x += 0.01; }, 'it turns': () => { box.rotation.y += 0.1; }, 'its size': () => { hold.scale.setScalar(1.1); }, 'it fades': () => { m.opacity = 0.5; }, 'its colour': () => { m.color.set('#f00'); }, 'its glow': () => { m.emissiveIntensity = 2; }, 'its picture is painted again': () => { map.needsUpdate = true; }, 'another shape': () => { box.geometry = new T.SphereGeometry(); }, 'its points move': () => { box.geometry.attributes.position.needsUpdate = true; }, 'one of many moves': () => { many.instanceMatrix.needsUpdate = true; }, 'the light': () => { lamp.intensity = 3; }, 'it goes': () => { hold.visible = false; } })) { change(); const now = lookOf(scene, [1]); assert.notEqual(now, was, what); was = now; }
});
