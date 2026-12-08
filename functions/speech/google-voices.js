// Google's shared prebuilt voice catalogue. These are provider voice IDs, not
// mappings to OpenAI voices or to private voice clones.
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/text-to-speech/overview
const voices = {
  Achernar: 'Soft', Achird: 'Friendly', Algenib: 'Gravelly', Algieba: 'Smooth',
  Alnilam: 'Firm', Aoede: 'Breezy', Autonoe: 'Bright', Callirrhoe: 'Easy-going',
  Charon: 'Informative', Despina: 'Smooth', Enceladus: 'Breathy', Erinome: 'Clear',
  Fenrir: 'Excitable', Gacrux: 'Mature', Iapetus: 'Clear', Kore: 'Firm',
  Laomedeia: 'Upbeat', Leda: 'Youthful', Orus: 'Firm', Puck: 'Upbeat',
  Pulcherrima: 'Forward', Rasalgethi: 'Informative', Sadachbia: 'Lively',
  Sadaltager: 'Knowledgeable', Schedar: 'Even', Sulafat: 'Warm',
  Umbriel: 'Easy-going', Vindemiatrix: 'Gentle', Zephyr: 'Bright', Zubenelgenubi: 'Casual',
};
export const GOOGLE_VOICES = Object.entries(voices).map(([name, quality]) => ({ id: `google:${name}`, label: `${name} · ${quality}` }));
export const isGoogleVoice = id => GOOGLE_VOICES.some(voice => voice.id === id);
