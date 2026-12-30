// What only the iPhone and iPad apps show, for main.tsx alone (native.ts says why).
import type { AppHost } from '../native/AppHost';

export const nativeWrongApp = () => import('../native/WrongApp').then((m) => ({ default: m.WrongApp }));
export const nativeHost = (): Promise<{ default: typeof AppHost }> => import('../native/AppHost').then((m) => ({ default: m.AppHost }));
