// A class task as it is saved, with its text and its answers put together, for test/task-line-ui.mjs.
import { doc, getDoc } from './mock/firestore';
export async function readTaskWhole(classId: string, itemId: string, id: string) {
  const path = `classes/${classId}/items/${itemId}/tasks/${id}`, read = async (p: string) => ((await getDoc(doc({} as never, p))).data() ?? {}) as any;
  const task = await read(path);
  return { ...task, content: task.restricted ? (await read(path + '/private/body')).content : task.content, key: await read(path + '/private/key') };
}
