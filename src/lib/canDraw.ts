/** Whether this device can draw in 3D. When it can't, a game shows its plain version. */
export const canDraw = () => {
  if ((window as { __miniPlain?: boolean }).__miniPlain) return false;
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
};
