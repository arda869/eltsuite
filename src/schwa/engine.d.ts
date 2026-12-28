export type SchwaState = 'dormant' | 'say' | 'wake' | 'happy' | 'rest' | 'think' | 'unsure' | 'found' | 'done' | 'point' | 'sleep' | 'greet' | 'peek' | 'nod' | 'yawn';
export type Pose = Record<string, [number, number]>;
export type Moving = {
  to: (state: SchwaState) => Moving;
  go: (x: number, y: number, how?: { size?: number; then?: SchwaState; how?: 'hop' | 'roll'; shade?: 0 | 1 }) => Moving;
  look: (x?: number, y?: number) => Moving;
  please: () => boolean;
  pose: () => Pose;
  end: () => void;
  readonly state: string;
};
export function Schwa(parent: HTMLElement, o?: { x?: number; y?: number; size?: number; state?: SchwaState; less?: boolean; shade?: 0 | 1; pose?: Pose; asleep?: () => void; manual?: boolean }): Moving;
