import * as T from 'three';
import type { Mood } from '../rival';
import { group, mesh, type Kit } from './kit';

// The computer the learner plays against (../rival.ts), where a game shows it going along: a small round robot that flies beside the way,
// never on it. Track dash has it at the side of the street, in front of the runner or beside them as the score goes.

export type Bot = { g: T.Group; pose: (p: { mood: Mood; /** Seconds since its mood changed. */ since: number; now: number; pace: number; calm: boolean }) => void };
export function rivalBot(kit: Kit, look: 'young' | 'adult'): Bot {
  const adult = look === 'adult', shell = kit.mat(adult ? '#efdcb4' : '#eef4fa', { rough: adult ? 0.35 : 0.4, coat: adult ? 0.5 : 0.6 }), trim = kit.mat(adult ? '#8a6a3c' : '#ff8a3d', { rough: 0.5 }), glass = kit.mat('#13222f', { rough: 0.2, coat: 0.8 });
  const light = kit.mat(adult ? '#ffd88a' : '#8df0ff', { glow: adult ? '#ffc86a' : '#5fe6ff', glowBy: 1.4 }), flame = kit.mat(adult ? '#ffb562' : '#7fe3ff', { glow: adult ? '#ff9a3d' : '#46d2ff', glowBy: 1.3, opacity: 0.85 });
  const eyes = [-1, 1].map((s) => mesh(kit.ball, light, s * 0.15, 0.58, 0.33, [0.065, 0.085, 0.04])), arms = [-1, 1].map((s) => { const a = group(mesh(kit.cap(0.065, 0.2), trim, 0, -0.16, 0), mesh(kit.ball, shell, 0, -0.32, 0, 0.1)); a.position.set(s * 0.4, 0.2, 0); return a; }), jet = mesh(kit.cyl(0.13, 0.02, 0.42, 14), flame, 0, -0.5, 0);
  // Its back is what the learner sees, so that has something on it too: a pack with a light.
  const g = group(mesh(kit.sph, shell, 0, 0, 0, [0.36, 0.38, 0.32]), mesh(kit.cyl(0.24, 0.16, 0.12), trim, 0, -0.33, 0), mesh(kit.box(0.72, 0.52, 0.56, 0.2), shell, 0, 0.6, 0), mesh(kit.box(0.56, 0.34, 0.1, 0.05), glass, 0, 0.59, 0.27), mesh(kit.cyl(0.025, 0.025, 0.2, 8), trim, 0, 0.95, 0), mesh(kit.ball, light, 0, 1.08, 0, 0.075), mesh(kit.box(0.36, 0.34, 0.16, 0.06), trim, 0, 0.02, -0.3), mesh(kit.ball, light, 0, 0.04, -0.39, 0.06), ...[-1, 1].map((s) => mesh(kit.cyl(0.1, 0.1, 0.1, 14), trim, s * 0.39, 0.6, 0).rotateZ(Math.PI / 2)), ...eyes, ...arms, jet);
  return {
    g,
    pose: ({ mood, since, now, pace, calm }) => {
      const glad = (mood === 'right' || mood === 'later') && since < 1.1 ? Math.sin((since / 1.1) * Math.PI) : 0, sad = mood === 'missed' && since < 1.2 ? Math.sin((since / 1.2) * Math.PI) : 0, still = calm ? 0 : 1;
      // It looks over its shoulder at the runner, and turns right round when it is pleased.
      g.rotation.set(-0.16 * pace * still + sad * 0.3, Math.PI - 0.7 - glad * still * 6.2832 * (since / 1.1 < 1 ? since / 1.1 : 0), sad * still * Math.sin(now * 22) * 0.12);
      arms.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (0.35 + glad * 2.2); a.rotation.x = sad * -0.8 + pace * 0.5; });
      eyes.forEach((e) => { e.scale.y = 0.085 * (sad > 0.1 || (!calm && now % 3.7 < 0.13) ? 0.2 : 1); });
      jet.scale.set(1, calm ? 1 : 0.85 + Math.sin(now * 31) * 0.18, 1);
    },
  };
}
