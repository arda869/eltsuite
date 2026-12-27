export type SchwaState = 'dormant' | 'say' | 'wake' | 'happy' | 'rest' | 'think' | 'found' | 'done' | 'point' | 'sleep';
export type Moving = {
  to: (state: SchwaState) => Moving;
  go: (x: number, y: number, how?: { size?: number; then?: SchwaState; how?: 'hop' | 'roll'; shade?: 0 | 1 }) => Moving;
  look: (x: number, y: number) => Moving;
  end: () => void;
  readonly state: string;
};
export function Schwa(parent: HTMLElement, o?: { x?: number; y?: number; size?: number; state?: SchwaState; less?: boolean; shade?: 0 | 1 }): Moving;
