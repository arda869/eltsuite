import * as react from 'react/jsx-dev-runtime';
import { withEmoji } from './draw';

type Make = (type: never, props: never, ...rest: never[]) => unknown;
export const Fragment = react.Fragment;
export const jsxDEV: Make = (type, props, ...rest) => (react.jsxDEV as unknown as Make)(type, withEmoji(type, props), ...rest);
