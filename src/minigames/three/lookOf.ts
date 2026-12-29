import type { BufferGeometry, Color, InstancedMesh, Light, Material, Object3D, Texture } from 'three';

const word = new Float32Array(1), bits = new Int32Array(word.buffer);
/** What this scene looks like, as one number: where everything visible stands, and its shapes, colours and pictures. Two scenes with the same
 * number give the same picture. */
export function lookOf(scene: Object3D, more: number[] = []): number {
  let n = 7; const add = (v: number) => { word[0] = v; n = (Math.imul(n, 31) + bits[0]) | 0; };
  const material = (any: Material) => {
    const m = any as Material & { id: number; color?: Color; emissive?: Color; emissiveIntensity?: number; map?: Texture | null };
    add(m.id); add(m.version); add(m.opacity); for (const c of [m.color, m.emissive]) if (c) { add(c.r); add(c.g); add(c.b); } add(m.emissiveIntensity ?? 0); if (m.map) { add(m.map.id); add(m.map.version); add(m.map.offset.x); add(m.map.offset.y); }
  };
  const look = (o: Object3D) => {
    if (!o.visible) return; add(o.id);
    for (const v of [o.position, o.scale]) { add(v.x); add(v.y); add(v.z); } add(o.quaternion.x); add(o.quaternion.y); add(o.quaternion.z); add(o.quaternion.w);
    const { geometry: g, material: m, instanceMatrix: i, instanceColor: c, count } = o as InstancedMesh & { geometry?: BufferGeometry; material?: Material | Material[] };
    if (g) { add(g.id); add(g.attributes.position && 'version' in g.attributes.position ? g.attributes.position.version : 0); add(g.drawRange.count); }
    if (m) (Array.isArray(m) ? m : [m]).forEach(material); if (i) { add(i.version); add(count); } if (c) add(c.version);
    const l = o as Light; if (l.isLight) { add(l.intensity); add(l.color.r); add(l.color.g); add(l.color.b); }
    o.children.forEach(look);
  };
  look(scene); more.forEach(add);
  return n;
}
