import { GenerationError } from '../ai/errors.js';
const invalidAudio = () => new GenerationError('output_validation');

// WAV carries its sample rate, unlike raw PCM. Keep the editor's lossless PCM
// contract and reject malformed, compressed, stereo or overlong audio.
export function wavPCM(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 7_700_000 || encoded.length % 4
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalidAudio();
  const wav = Buffer.from(encoded, 'base64');
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE'
    || wav.readUInt32LE(4) + 8 !== wav.length) throw invalidAudio();
  let format, pcm, offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4), size = wav.readUInt32LE(offset + 4), start = offset + 8;
    if (start + size > wav.length) throw invalidAudio();
    if (id === 'fmt ') {
      if (format || size < 16) throw invalidAudio();
      format = { code: wav.readUInt16LE(start), channels: wav.readUInt16LE(start + 2), rate: wav.readUInt32LE(start + 4),
        byteRate: wav.readUInt32LE(start + 8), blockAlign: wav.readUInt16LE(start + 12), bits: wav.readUInt16LE(start + 14) };
    }
    if (id === 'data') { if (pcm) throw invalidAudio(); pcm = wav.subarray(start, start + size); }
    offset = start + size + (size % 2);
  }
  if (offset !== wav.length || !format || !pcm || format.code !== 1 || format.channels !== 1 || format.bits !== 16
    || ![8000, 16000, 22050, 24000, 44100, 48000].includes(format.rate) || format.blockAlign !== 2 || format.byteRate !== format.rate * 2
    || pcm.length % 2 || pcm.length < format.rate * 0.2 || pcm.length > format.rate * 120) throw invalidAudio();
  return { pcm: pcm.toString('base64'), rate: format.rate };
}

