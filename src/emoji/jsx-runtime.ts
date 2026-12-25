// What the app's own files use in place of react/jsx-runtime (scripts/emoji-vite.mjs), so that no screen has to
// remember to draw emoji: see draw.ts.
import * as react from 'react/jsx-runtime';
import { withEmoji } from './draw';

type Make = (type: never, props: never, ...rest: never[]) => unknown;
export const Fragment = react.Fragment;
export const jsx: Make = (type, props, ...rest) => (react.jsx as Make)(type, withEmoji(type, props), ...rest);
export const jsxs: Make = (type, props, ...rest) => (react.jsxs as Make)(type, withEmoji(type, props), ...rest);
