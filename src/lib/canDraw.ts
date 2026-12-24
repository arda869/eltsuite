/** Whether this device can draw in 3D. When it can't, a game shows its plain version. `flat`: it only has to draw the simple look, as every device can. */
export const canDraw = (flat = false) => {
  if ((window as { __miniPlain?: boolean }).__miniPlain) return false;
  if (flat) return true;
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
};
