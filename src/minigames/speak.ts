// A stand-in with the shape of the shared voice (voice.ts), until it is merged: the device's own voice only.
export async function speak(text: string): Promise<boolean> {
  const s = typeof window === 'undefined' ? null : window.speechSynthesis, voice = s?.getVoices().find((v) => /^en([-_]|$)/i.test(v.lang));
  if (!s || !voice) return false;
  return new Promise((done) => { const u = new SpeechSynthesisUtterance(text); u.lang = voice.lang; u.rate = 0.9; u.onend = () => done(true); u.onerror = () => done(false); s.speak(u); });
}
