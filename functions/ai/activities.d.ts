import type {JSONContent} from '@tiptap/react';
import type {AnswerKey} from '../../src/lib/questions';
export function nativeTask(task:unknown,index:number,namespace?:string):{content:JSONContent;key:AnswerKey;activities?:Record<string,JSONContent>;notes:string};
