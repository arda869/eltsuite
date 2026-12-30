export type PlaceNow = 'open' | 'gone' | 'hidden' | 'locked' | 'topic' | 'task' | 'few';
export function placeNow(p: { item?: object | null; topic?: object | null; tasks?: object[]; live?: object | null; survey: string; anonymous: boolean; fewest: number; now: number }): PlaceNow;
