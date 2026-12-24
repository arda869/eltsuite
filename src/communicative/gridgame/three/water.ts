import * as T from 'three';
import type { Kit } from '../../../minigames/three/kit';

// Moving water for a flat surface: ripples that catch the light, deeper and shallower places, and, in the bright look,
// the net of light on a shallow floor. One `time` moves all the water in the picture.
export type Water = { mat: (o: { deep: string; pale: string; net?: number; netColour?: string; size?: number; wave?: number; /** Sharp little crests, for bright shallow water; 0 is a smooth, heavy sea. */ crisp?: number; /** How strongly a lamp shines back from it. */ glint?: number; rough?: number; metal?: number }) => T.MeshStandardMaterial; time: { value: number } };
export function makeWater(kit: Kit): Water {
  const time = { value: 0 };
  return {
    time,
    mat: ({ deep, pale, net = 0, netColour = '#ffffff', size = 1, wave = 1, crisp = 1, glint = 1, rough = 0.16, metal = 0 }) => {
      const m = kit.keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: rough, metalness: metal, envMapIntensity: 1.2 }));
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uT: time, uDeep: { value: new T.Color(deep) }, uPale: { value: new T.Color(pale) }, uNetC: { value: new T.Color(netColour) }, uNet: { value: net }, uSize: { value: size }, uWave: { value: wave }, uCrisp: { value: crisp }, uGlint: { value: glint } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; uniform float uT, uNet, uSize, uWave, uCrisp, uGlint; uniform vec3 uDeep, uPale, uNetC;
vec2 spot2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float swell(vec2 p) { float h = 0., a = 1.; for (int i = 0; i < 5; i++) { p += .55 * sin(p.yx * 1.13 + uT * (.35 + .09 * float(i)) + float(i) * 1.7); h += a * sin(p.x * 1.15 + p.y * .8 + uT * .7); p = mat2(1.32, .92, -.92, 1.32) * p; a *= .56; } return h; }
float spot1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(spot1(i), spot1(i + vec2(1., 0.)), f.x), mix(spot1(i + vec2(0., 1.)), spot1(i + 1.), f.x), f.y); }
// The skin of the water: long low waves with small ones running over them, two ways at once.
float skin(vec2 p) { float h = 0., a = 1.; vec2 go = vec2(.5, .22) * uT; for (int i = 0; i < 4; i++) { float s = soft(p + go); h += a * mix(1.5 * s, 1. - abs(2. * s - 1.), uCrisp) + a * .6 * soft(p * 1.3 - go * .8 + 7.); p = mat2(1.5, 1.1, -1.1, 1.5) * p; go *= 1.25; a *= mix(.2, .42, uCrisp); } return h; }
float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), o = .5 + .42 * sin(uT * .8 + 6.283 * spot2(i + g)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
vec2 wp = vAt.xz * uSize; float lift = swell(wp * .9);
diffuseColor.rgb *= mix(uDeep, uPale, smoothstep(-1.6, 1.9, lift + .6 * sin(wp.x * .21 + 1.) * sin(wp.y * .17)));
if (uNet > 0.) { float c = 1. - smoothstep(0., .16, cells(wp * 1.15 + .25 * lift)); diffuseColor.rgb = mix(diffuseColor.rgb, uNetC, c * uNet * (.6 + .4 * sin(wp.x * .4 + uT * .3))); }`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 q = vAt.xz * uSize * 1.5; float e = max(.05, 1.6 * max(length(dFdx(q)), length(dFdy(q)))); float h0 = skin(q), hx = skin(q + vec2(e, 0.)), hz = skin(q + vec2(0., e)); vec3 up = normalize(vec3(-(hx - h0) / e, 14. / max(uWave, .01), -(hz - h0) / e)); normal = normalize((viewMatrix * vec4(up, 0.)).xyz); }`)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= uGlint;\n{ vec3 sea = vec3(.62, .95, 1.); float a = dot(reflectedLight.directSpecular, vec3(.33)), b = dot(reflectedLight.indirectSpecular, vec3(.33)); reflectedLight.directSpecular = mix(1.25 * a * sea, reflectedLight.directSpecular, uCrisp); reflectedLight.indirectSpecular = mix(b * sea, reflectedLight.indirectSpecular, uCrisp); }');
      };
      m.customProgramCacheKey = () => 'grid-water';
      return m;
    },
  };
}
