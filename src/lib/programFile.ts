// Programs and scripts are not kept anywhere in ELT Suite: what a teacher or learner adds here, other people open. Every way
// of adding a file of any kind asks this one question. The end of the name says it; for one given another name, its first bytes do.

const ENDS = new Set(('exe msi msp msix appx com scr pif bat cmd ps1 psm1 vbs vbe js jse mjs cjs wsf wsh hta cpl dll sys lnk reg inf scf gadget application '
  + 'jar app command dmg pkg mpkg scpt apk aab ipa xapk deb rpm appimage run bin elf so sh bash zsh csh fish ksh py pyw pyc pl rb php').split(' '));
/** By its name alone. */
export const programName = (name: string) => ENDS.has(/\.([a-z0-9]+)[\s.]*$/i.exec(name)?.[1].toLowerCase() ?? '');
/** By how it starts: a Windows, Linux or Mac program, a Java class, or a script that says what runs it. */
export function programBytes(b: Uint8Array): boolean {
  const is = (...x: number[]) => x.every((v, i) => b[i] === v), mac = [0xce, 0xcf].some((v) => is(v, 0xfa, 0xed, 0xfe)) || [0xce, 0xcf].some((v) => is(0xfe, 0xed, 0xfa, v)) || is(0xca, 0xfe, 0xba, 0xbe);
  // “MZ” may also be how a text begins: a program has empty bytes straight after.
  return mac || is(0x7f, 0x45, 0x4c, 0x46) || (is(0x4d, 0x5a) && b.subarray(2, 64).includes(0)) || (is(0x23, 0x21) && b.subarray(2, 4).some((v) => v === 0x2f));
}
export async function isProgram(f: File): Promise<boolean> {
  if (programName(f.name)) return true;
  return programBytes(new Uint8Array(await f.slice(0, 64).arrayBuffer().catch(() => new ArrayBuffer(0))));
}
/** Why not. It finishes “setup.exe”: … */
export const PROGRAM_WHY = 'it’s a program or a script. Those can harm the device of whoever opens them, so we don’t keep them here.';
