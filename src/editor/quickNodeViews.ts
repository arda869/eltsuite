import { Editor } from '@tiptap/core';

// Tiptap works out what every element of an editor can be given again for each element it draws itself, so with our
// sixty or so elements that was most of the time it took to make an editor. What it finds never changes in one editor,
// so it is found once.
type Manager = { attributes: unknown };
const own = Editor.prototype as unknown as { createExtensionManager: (this: { extensionManager: Manager }) => void }, base = own.createExtensionManager;
own.createExtensionManager = function () {
  base.call(this);
  const manager = this.extensionManager, find = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(manager), 'attributes')?.get;
  if (!find) return;
  let found: unknown;
  Object.defineProperty(manager, 'attributes', { configurable: true, get: () => (found ??= find.call(manager)) });
};
