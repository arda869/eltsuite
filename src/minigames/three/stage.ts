import * as T from 'three';
import type { WorldApi } from '../world';
import { aspectOf, type Cam } from '../places';
import type { Kit, V3 } from './kit';

/** What a world stands on: its scene and camera, the parts to build it from, and the way between the world and the
 * frame. The camera is the frame's own, 4 by 3 (or 3 by 4, `tall`): the engine shows more round it where the screen has room
 * (engine.ts). Places in the frame are fractions, 0 to 1 from the top left. */
export class Stage<A = WorldApi> {
  readonly scene = new T.Scene();
  readonly cam = new T.PerspectiveCamera(36, 4 / 3, 0.1, 400);
  /** The frame is 3 by 4, for a phone held upright. Only in games that ask for it (`tall` in kinds.ts). */
  tall = false;
  constructor(readonly kit: Kit, readonly api: A) {}
  /** Looks the way a plan in places.ts says. */
  see(c: Cam) { this.tall = c.tall; this.cam.aspect = aspectOf(c.tall); this.aim(new T.Vector3(...c.look), c.from, c.far); }
  private ray = new T.Raycaster();
  /** Where a place in the frame is in the world, on a plane facing the front at this depth, or lying at this height. */
  point(x: number, y: number, plane: { z: number } | { y: number }) {
    this.ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), this.cam);
    const p = 'z' in plane ? new T.Plane(new T.Vector3(0, 0, 1), -plane.z) : new T.Plane(new T.Vector3(0, 1, 0), -plane.y);
    return this.ray.ray.intersectPlane(p, new T.Vector3()) ?? new T.Vector3();
  }
  /** Where a point of the world is in the frame. */
  place(v: T.Vector3) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }; }
  /** Looks at a point from this direction, this far away. */
  aim(look: T.Vector3, from: V3, far: number) { this.cam.position.copy(look).addScaledVector(new T.Vector3(...from).normalize(), far); this.cam.lookAt(look); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); }
  /** Stands the camera in this direction, as close as keeps every point inside this part of the frame. */
  frame(points: V3[], from: V3, box = { left: 0.02, right: 0.98, top: 0.02, bottom: 0.98 }) {
    const all = points.map((p) => new T.Vector3(...p)), look = new T.Vector3();
    all.forEach((p) => look.add(p)); look.divideScalar(all.length);
    let d = 20;
    for (let i = 0; i < 40; i++) {
      this.aim(look, from, d);
      const s = all.map((p) => this.place(p)), x0 = Math.min(...s.map((p) => p.x)), x1 = Math.max(...s.map((p) => p.x)), y0 = Math.min(...s.map((p) => p.y)), y1 = Math.max(...s.map((p) => p.y));
      const high = 2 * d * Math.tan((this.cam.fov * Math.PI) / 360), right = new T.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 1);
      look.addScaledVector(right, ((x0 + x1) / 2 - (box.left + box.right) / 2) * high * this.cam.aspect).addScaledVector(up, -((y0 + y1) / 2 - (box.top + box.bottom) / 2) * high);
      d = Math.min(120, Math.max(4, d * (1 + (Math.max((x1 - x0) / (box.right - box.left), (y1 - y0) / (box.bottom - box.top)) - 1) * 0.8)));
    }
    this.aim(look, from, d);
  }
  light(sun: string, power: number, from: V3, up: string, down: string, sky: number, size: number, /** A white light from behind, for the edges of toys. None in a grown-up world: a polished table or floor mirrors it as a glare. */ back = this.kit.look === 'adult' ? 0 : 0.55) {
    const d = new T.DirectionalLight(sun, power), c = d.shadow.camera;
    d.position.set(...from).multiplyScalar(1.6); d.castShadow = true; d.shadow.mapSize.setScalar(this.kit.fine ? 4096 : 1024);
    c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 60;
    d.shadow.bias = -0.0004; d.shadow.normalBias = 0.03; d.shadow.radius = this.kit.fine ? 5 : 2;
    const rim = new T.DirectionalLight('#ffffff', back); rim.position.set(-from[0], from[1] * 0.6, -from[2] * 1.4);
    this.scene.add(d, d.target, new T.HemisphereLight(up, down, sky * 0.82)); if (back) this.scene.add(rim);
    return d;
  }
}
