import { trackedFetch } from '../costs/fetch.js';

export const ELEVEN_MUSIC_MODELS = ['music_v1', 'music_v2', 'music_v2_5'];

function lyricLines(lyrics) {
  const result = [];
  for (const source of lyrics.split(/\r?\n/u)) {
    let line = source.trim();
    while (line.length > 200) {
      const cut = line.slice(0, 201).search(/\s+\S*$/u);
      if (cut <= 0) throw Error('ElevenLabs needs lyric lines shorter than 200 characters. Add line breaks without changing your words.');
      result.push(line.slice(0, cut)); line = line.slice(cut).trimStart();
    }
    if (line) result.push(line);
  }
  return result;
}

export function elevenMusicPlan(brief, model) {
  if (!ELEVEN_MUSIC_MODELS.includes(model)) throw Error('The selected music model is not supported.');
  if (typeof brief.lyrics !== 'string' || !brief.lyrics.trim() || brief.lyrics.length > 6000 || !Number.isFinite(brief.duration) || brief.duration < 3 || brief.duration > 180) throw Error('Complete the song brief before creating music.');
  const lines = lyricLines(brief.lyrics), total = Math.round(brief.duration * 1000);
  const count = Math.max(Math.ceil(lines.length / 30), Math.ceil(total / 120000)), linesPerChunk = Math.ceil(lines.length / count);
  if (!lines.length || total / count < 3000) throw Error('There are too many lyric lines for this song length. Choose a longer song or shorten the lyrics.');
  const styles = [brief.style, brief.delivery, 'English lyrics', 'clearly articulated vocals', 'natural classroom pace', 'age-appropriate for ' + brief.audience, 'language level ' + brief.level]
    .filter(value => typeof value === 'string' && value.trim()).map(value => value.slice(0, 200));
  const sections = Array.from({ length: count }, (_, index) => ({
    duration_ms: Math.floor(total / count) + (index === count - 1 ? total % count : 0),
    lines: lines.slice(index * linesPerChunk, (index + 1) * linesPerChunk),
  }));
  if (model === 'music_v1') return {
    positive_global_styles: styles, negative_global_styles: ['added lyrics', 'repeated lyrics not supplied'],
    sections: sections.map((section, index) => ({ section_name: 'Part ' + (index + 1), positive_local_styles: section.lines.length ? ['sing supplied lyrics once in order'] : ['instrumental only'], negative_local_styles: [], ...section })),
  };
  return { chunks: sections.map(section => ({
    text: section.lines.length ? section.lines.join('\n') : '[Instrumental]', duration_ms: section.duration_ms,
    positive_styles: [...styles, section.lines.length ? 'sing supplied lyrics once in order' : 'instrumental only'], negative_styles: ['added lyrics', 'repeated lyrics not supplied'], context_adherence: 'high',
  })) };
}

export async function generateElevenSong(key, brief, { model, fetchImpl = trackedFetch, timeout = 420000 } = {}) {
  if (!key) throw Error('ElevenLabs music is not configured. Ask a super admin to save and check the provider key.');
  const composition_plan = elevenMusicPlan(brief, model);
  const response = await fetchImpl('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ model_id: model, composition_plan, store_for_inpainting: false }),
  });
  if (!response.ok) throw Error([401, 403, 404].includes(response.status)
    ? 'ElevenLabs music needs an administrator to check model access, key permissions and billing. Your lyrics are kept.'
    : response.status === 429 ? 'ElevenLabs music is busy or its allowance has been reached. Your lyrics are kept.'
    : 'ElevenLabs could not create this song. Review the original lyrics and try again. Your lyrics are kept.');
  const contentLength = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 12_000_000) throw Error('The music service returned an audio file that is too large.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 100 || bytes.length > 12_000_000) throw Error('The music service returned an invalid audio file.');
  const mime = (response.headers?.get?.('content-type') ?? 'audio/mpeg').split(';')[0].trim();
  if (!['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(mime)) throw Error('The music service returned an unsupported audio format.');
  // The original approved lyrics remain authoritative; this endpoint returns no
  // verified transcript and must not claim that new lyrics were recognised.
  return { bytes, mime: 'audio/mpeg', providerLyrics: '' };
}

export async function checkElevenMusicModel(model, { key, fetchImpl = trackedFetch, timeout = 90000 } = {}) {
  await generateElevenSong(key, { duration: 3, lyrics: 'Hello.', style: 'Soft acoustic', delivery: 'Solo singer', audience: 'Adults', level: 'A1' }, { model, fetchImpl, timeout });
  return { available: true, model };
}
