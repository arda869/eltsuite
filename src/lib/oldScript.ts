import type { JSONContent } from '@tiptap/react';
import type { PastedTask } from './oldScriptRead';
import type { SuiteScriptTypes } from './suiteScript';
import { isSuiteScript } from './suiteScriptHeader';

// The older text form (“SuiteScript v1”). Nothing writes it any more, but text saved in it still pastes.

export { isSuiteScript as isOldScript };
export type { PastedTask };
/** Whether an older text holds whole tasks. */
export const oldScriptTasks = (text: string) => isSuiteScript(text) && /^\s*@(?:task|activity)\(/m.test(text);
export const readOldScript = async (text: string, types: SuiteScriptTypes, space: string): Promise<JSONContent[]> => (await import('./oldScriptRead')).readOldScript(text, types, space);
export const readOldTasks = async (text: string, types: SuiteScriptTypes, space: string): Promise<PastedTask[]> => (await import('./oldScriptRead')).readOldTasks(text, types, space);
