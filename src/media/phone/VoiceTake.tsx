import { useEffect, useRef, useState } from 'react';
import { PhoneSheet } from '../../components/phone';
import { atRate } from '../../lib/audioEncode';
import { decodeSound, toMono } from '../../lib/sound';
import { CountIn, letGo, MicInput, MicMeter, micError, openMic, useCountIn, useMicCheck, type Mic } from '../TakeCheck';
import { clock } from './takeTimes';

// Another voice in a recording: the count of three, then what there is plays while you talk.

export function VoiceTake({ mic, mics, onMic, rate, play, stop, onDone, onClose }: { mic: Mic; mics: MediaDeviceInfo[]; onMic: (m: Mic) => void; rate: number; /** The recording, from the line. */ play: () => void; stop: () => void; onDone: (samples: Float32Array) => void; onClose: () => void }) {
  const [stage, setStage] = useState<'ready' | 'count' | 'rec' | 'reading'>('ready'), [error, setError] = useState(''), [secs, setSecs] = useState(0);
  const check = useMicCheck(true, mic), count = useCountIn(), live = useRef(true), rec = useRef<MediaRecorder | null>(null);
  const drop = () => { const r = rec.current; rec.current = null; if (r) { r.onstop = null; if (r.state !== 'inactive') r.stop(); letGo(r.stream); } };
  useEffect(() => { live.current = true; return () => { live.current = false; count.stop(); drop(); stop(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stage !== 'rec') return;
    const from = performance.now(), t = window.setInterval(() => setSecs((performance.now() - from) / 1000), 200);
    return () => window.clearInterval(t);
  }, [stage]);
  const start = async () => {
    setError(''); setSecs(0); setStage('count');
    if (!(await count.run()) || !live.current) return;
    let stream: MediaStream | undefined;
    try {
      stream = check.stream()?.clone() ?? (await openMic(mic));
      if (!live.current) return letGo(stream);
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), parts: Blob[] = [], own = stream;
      r.ondataavailable = (e) => void (e.data.size && parts.push(e.data));
      r.onstop = () => { letGo(own); void read(new Blob(parts, { type: r.mimeType || 'audio/webm' })); };
      r.start(250); rec.current = r; play(); setStage('rec');
    } catch (e) { letGo(stream); if (live.current) { setError(micError(e)); setStage('ready'); } }
  };
  const read = async (blob: Blob) => {
    try {
      const b = await decodeSound(blob), x = toMono(b);
      if (x.length < b.sampleRate / 10) throw Error('empty');
      const y = b.sampleRate === rate ? x : await atRate(x, b.sampleRate, rate);
      if (live.current) onDone(y);
    } catch (e) { console.warn(e); if (live.current) { setError('We couldn’t hear anything in the new voice. Try again. Your recording is as it was.'); setStage('ready'); } }
  };
  const finish = () => { const r = rec.current; if (!r) return; rec.current = null; stop(); setStage('reading'); r.stop(); };
  return (
    <PhoneSheet title="Record another voice" onClose={onClose} className="pe-sheet">
      <div className="pe-voice" aria-live="polite">
        {stage === 'ready' ? <><p>The new voice starts at the line and has its own track. You’ll hear the recording while you talk, so wear headphones.</p>
          <MicInput label="Microphone" mic={mic} mics={mics} onChange={onMic} />{!check.error && <MicMeter check={check} />}
          {(error || check.error) && <p className="error" role="alert">{error || check.error}</p>}</>
          : stage === 'count' ? <p className="pe-big"><CountIn words="Talk in" left={count.left} /></p>
            : stage === 'rec' ? <><p className="pe-big" role="timer" aria-live="off">{clock(secs)}</p><MicMeter check={check} /></>
              : <p className="pe-big">Getting the new voice ready…</p>}
      </div>
      <div className="pe-acts">{stage === 'ready' ? <button type="button" className="btn primary" disabled={!!check.error} onClick={() => void start()}>Record</button>
        : stage === 'rec' ? <button type="button" className="btn primary" onClick={finish}>Stop recording</button> : <button type="button" className="btn" disabled={stage === 'reading'} onClick={() => { count.stop(); setStage('ready'); }}>Stop</button>}</div>
    </PhoneSheet>
  );
}
