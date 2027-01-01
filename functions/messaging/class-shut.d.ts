export const KEPT_DAYS: number;
export function chatsFollowClass(db: unknown, classId: string, none: unknown, stopped?: string[]): Promise<number>;
export function learnerLeft(db: unknown, classId: string, learnerId: string, none: unknown): Promise<number>;
export function eraseClassChats(db: unknown, classId: string, none: unknown): Promise<number>;
