import { playShort } from '../../lib/oneSound';
import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { SPEECH_VOICES } from '../../lib/speech';
import { uploadVoicePreview } from '../../lib/voicePreviews';

// Super Admin → Sounds for everyone → Voice samples: what a teacher hears when they listen to a voice before they choose it.
const nameOf = (voice: string) => voice.charAt(0).toUpperCase() + voice.slice(1);

export function VoicePreviews() {
  const [clips, setClips] = useState<Record<string, { data: string; name: string }>>({});
  const [busy, setBusy] = useState('');
  const [playing, setPlaying] = useState('');
  const [error, setError] = useState('');
  const pick = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const sound = useRef<HTMLAudioElement | null>(null);
  useEffect(() => onSnapshot(collection(db, 'voicePreviews'), (s) => setClips(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as { data: string; name: string }]))), () => setError('We couldn’t load the voice samples. Check your connection and reload the page.')), []);
  const stop = () => (sound.current?.pause(), (sound.current = null), setPlaying(''));
  useEffect(() => () => void sound.current?.pause(), []);
  const listen = (voice: string) => {
    const again = playing === voice;
    stop();
    if (again) return;
    const a = (sound.current = new Audio(clips[voice].data));
    a.onended = () => sound.current === a && stop();
    setPlaying(voice);
    a.onpause = () => sound.current === a && stop();
    void playShort(a).catch(() => (stop(), setError('We couldn’t play that sample. Add it again.')));
  };
  const add = async (voice: string, file: File) => {
    stop();
    setBusy(voice);
    setError('');
    try {
      await uploadVoicePreview(voice, file);
    } catch (e) {
      // Our own words (too long, too big) are plain; a browser's are not.
      const own = e instanceof Error && /^(Choose|This preview)/.test(e.message);
      setError(own ? (e as Error).message : 'We couldn’t use that file. Try another MP3 or WAV.');
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <p className="hint">A short sample of each voice, up to 30 seconds. Teachers listen to it before they choose a voice. The voice itself stays the same.</p>
      <div className="sfx-list">
        {SPEECH_VOICES.map((voice) => (
          <div key={voice} className="sfx-row vp-row">
            <button type="button" className="btn small-btn" disabled={!clips[voice]} aria-label={`${playing === voice ? 'Stop' : 'Listen to'} ${nameOf(voice)}`} onClick={() => listen(voice)}>
              {playing === voice ? 'Stop' : 'Listen'}
            </button>
            <span className="sfx-l">{nameOf(voice)}</span>
            <span className="hint">{clips[voice]?.name ?? 'No sample yet'}</span>
            <span className="sfx-acts">
              <button type="button" className="btn small-btn" disabled={!!busy} aria-label={`${clips[voice] ? 'Change the sample for' : 'Add a sample for'} ${nameOf(voice)}`} onClick={() => ((pick.current = voice), input.current?.click())}>
                {busy === voice ? 'Uploading…' : clips[voice] ? 'Change' : 'Add a sample'}
              </button>
            </span>
          </div>
        ))}
      </div>
      <input ref={input} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(pick.current, f); }} />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
