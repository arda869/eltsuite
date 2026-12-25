// A new gap or question a teacher adds puts the cursor in itself, ready to type. One that came with pasted text
// doesn’t: the cursor stays in the task, so what is typed next goes there, and Undo takes the whole paste back.
let pasting = false;
/** For as long as the pasted elements take to appear. */
export function holdFocus() { pasting = true; window.setTimeout(() => { pasting = false; }, 300); }
export const justPasted = () => pasting;
