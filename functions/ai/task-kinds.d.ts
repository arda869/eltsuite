export type TaskAim = 'reading' | 'listening' | 'speaking' | 'writing' | 'grammar' | 'vocabulary' | 'pronunciation' | 'game';
export const TASK_AIMS: TaskAim[];
export const LEVELS: string[];
export function aimsIn(words: string): TaskAim[];
