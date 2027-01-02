// Server-owned allowlist. Prices are USD per million tokens. Google Cloud prices
// verified 6 December 2026; existing default model rates are unchanged.
// Claude prices verified 31 December 2026.
// https://developers.openai.com/api/docs/pricing
// https://cloud.google.com/model-garden/pricing
// https://cloud.google.com/model-garden/partner-models/pricing
// https://platform.claude.com/docs/en/about-claude/pricing
// Saved routes never change the default or permit an arbitrary provider/model/endpoint.
import { isClosing, closingOf, CLOSING_NOTICE_DAYS } from './model-closings.js';
export const TEXT_MODELS = {
  'gpt-6.1-sol': { label: 'GPT 6.1 Sol', provider: 'OpenAI', family: 'GPT', input: 2, cachedInput: 0.1, output: 10, maxOutputTokens: 24000, supportsImages: true, note: 'Current default for planning and checking teaching materials.' },
  'gpt-6.1-terra': { label: 'GPT 6.1 Terra', provider: 'OpenAI', family: 'GPT', input: 1, cachedInput: 0.05, output: 5, maxOutputTokens: 24000, supportsImages: true, note: 'A faster option for short, well-defined jobs.' },
  'gpt-6.2-astra': { label: 'GPT 6.2 Astra', provider: 'OpenAI', family: 'GPT', api: 'openai', requiredKey: 'openai', requiresCheck: true, input: 8, cachedInput: 0.4, output: 40, maxOutputTokens: 128000, supportsImages: true, note: 'OpenAI’s most capable model. ELT Suite allows 25,000 input and 6,000 output tokens per call to preserve the spending allowance.' },
  'gpt-6.2-sol': { label: 'GPT 6.2 Sol', provider: 'OpenAI', family: 'GPT', api: 'openai', requiredKey: 'openai', requiresCheck: true, input: 2, cachedInput: 0.1, output: 10, maxOutputTokens: 128000, supportsImages: true, note: 'Current general-purpose model with the existing ELT Suite spending allowance.' },
  'gpt-6-luna': { label: 'GPT 6 Luna', provider: 'OpenAI', family: 'GPT', api: 'openai', requiredKey: 'openai', requiresCheck: true, input: 0.1, cachedInput: 0.01, output: 0.5, maxOutputTokens: 128000, supportsImages: true, note: 'Fast, inexpensive option for focused tasks.' },
  'claude-fable-5-2': { label: 'Claude Fable 5.2', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 8, cachedInput: 0.2, output: 40, maxOutputTokens: 128000, supportsImages: true, note: 'Demanding reasoning. ELT Suite caps input at 25,000 and output at 6,000 tokens. Anthropic requires 30-day data retention for this model.' },
  'claude-opus-5-6': { label: 'Claude Opus 5.6', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 4, cachedInput: 0.2, output: 20, maxOutputTokens: 128000, supportsImages: true, note: 'Advanced reasoning. ELT Suite caps input at 50,000 and output at 12,000 tokens to preserve the spending allowance. Anthropic requires 30-day data retention for this model.' },
  'claude-opus-5-5': { label: 'Claude Opus 5.5', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 4, cachedInput: 0.2, output: 20, maxOutputTokens: 128000, supportsImages: true, note: 'Advanced reasoning. ELT Suite caps input at 50,000 and output at 12,000 tokens to preserve the spending allowance.' },
  'claude-sonnet-5-6': { label: 'Claude Sonnet 5.6', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 2, cachedInput: 0.1, output: 10, maxOutputTokens: 128000, supportsImages: true, note: 'Balances reasoning quality and speed using your saved Anthropic key.' },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 2, cachedInput: 0.1, output: 10, maxOutputTokens: 128000, supportsImages: true, note: 'Balances reasoning quality and speed using your saved Anthropic key.' },
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', provider: 'Anthropic', family: 'Claude', api: 'anthropic', requiredKey: 'anthropic', requiresCheck: true, input: 0.1, cachedInput: 0.01, output: 0.5, maxOutputTokens: 128000, supportsImages: true, note: 'Fast, inexpensive option. Requests stay below the 100,000-input-token higher-price threshold.' },
  'gemini-3-flash-preview': { label: 'Gemini 3 Flash', provider: 'Google Cloud', family: 'Gemini', api: 'google-cloud', region: 'global', requestModel: 'google/gemini-3-flash-preview', input: 0.5, cachedInput: 0.05, output: 3, maxOutputTokens: 65536, supportsImages: true, preview: true, note: 'Google Cloud managed model. Preview; verify access before selecting.' },
  'deepseek-v4.1-flash-1017-maas': { label: 'DeepSeek V4.1 Flash 1017', provider: 'Google Cloud', family: 'DeepSeek', api: 'google-cloud', region: 'global', requestModel: 'deepseek-ai/deepseek-v4.1-flash-1017-maas', input: 0.3, cachedInput: 0.006, output: 1.2, maxOutputTokens: 1048576, supportsImages: true, preview: true, note: 'Google Cloud managed model. Preview availability confirmed through at least 31 December 2026.' },
  'gemini-3.1-pro-preview': { label: 'Gemini 3.1 Pro', provider: 'Google Cloud', family: 'Gemini', api: 'google-cloud', region: 'global', requestModel: 'google/gemini-3.1-pro-preview', input: 2, cachedInput: 0.2, output: 12, maxOutputTokens: 65536, supportsImages: true, preview: true, note: 'Advanced reasoning. ELT Suite caps output at 20,000 tokens to preserve the spending allowance.' },
  'deepseek-v4.1-flash-maas': { label: 'DeepSeek V4.1 Flash', provider: 'Google Cloud', family: 'DeepSeek', api: 'google-cloud', region: 'global', requestModel: 'deepseek-ai/deepseek-v4.1-flash-maas', input: 0.3, cachedInput: 0.03, output: 1.2, maxOutputTokens: 1048576, supportsImages: true, preview: true, note: 'Earlier Flash version, still listed in Google Cloud. Preview availability must pass a live check.' },
  'deepseek-flash': { label: 'DeepSeek V4.1 Flash 1017', provider: 'DeepSeek', family: 'DeepSeek', api: 'deepseek', requiredKey: 'deepseek', requiresCheck: true, input: 0.3, cachedInput: 0.006, output: 1.2, maxOutputTokens: 393216, supportsImages: true, note: 'Direct API using your saved DeepSeek key. Peak list prices shown; off-peak usage costs less.' },
  'deepseek-v4-pro': { label: 'DeepSeek V4 Pro 0813', provider: 'DeepSeek', family: 'DeepSeek', api: 'deepseek', requiredKey: 'deepseek', requiresCheck: true, input: 1.32, cachedInput: 0.044, output: 3.96, maxOutputTokens: 393216, supportsImages: false, note: 'Direct reasoning model using your saved DeepSeek key. Peak list prices shown.' },
};
for (const [id, model] of Object.entries(TEXT_MODELS)) {
  model.modality = 'text';
  if (model.api === 'google-cloud') model.requiresCheck = true;
  model.reasoningEfforts = model.provider === 'OpenAI' || model.api === 'anthropic' ? [...(['gpt-6.1-terra', 'gpt-6-luna'].includes(id) ? ['none'] : []), 'low', 'medium', 'high', 'xhigh', 'max']
    : model.family === 'Gemini' ? [...(id === 'gemini-3-flash-preview' ? ['minimal'] : []), 'low', 'medium', 'high']
    : model.api === 'deepseek' ? ['none', 'low', 'medium', 'high', 'max'] : [];
  model.defaultReasoningEffort = model.reasoningEfforts.includes('low') ? 'low' : null;
  if (model.api === 'deepseek') model.reasoningNote = 'DeepSeek maps Medium to High; other listed levels are sent directly.';
}
export const DEFAULT_TEXT_MODEL = 'gpt-6.1-sol';

// Slower models make single tasks, not whole lessons: a whole lesson is many long calls in a row,
// and on these it can run past the time a teacher can wait. Flagged here, never named in copy.
export const SLOW_TEXT_MODELS = new Set(['gpt-6.2-astra', 'claude-fable-5-2', 'claude-opus-5-6', 'claude-opus-5-5', 'deepseek-v4-pro']);
for (const id of SLOW_TEXT_MODELS) if (TEXT_MODELS[id]) TEXT_MODELS[id].slow = true;
export const isSlowModel = id => SLOW_TEXT_MODELS.has(id);

// Media choices are separate from the text budget. Only implemented adapters are
// registered here; voice, picture and song usage retain their existing quotas.
export const MEDIA_MODELS = {
  'gpt-image-2.5-flare': { label: 'GPT Image 2.5 Flare', provider: 'OpenAI', family: 'GPT Image', api: 'openai', modality: 'image', input: 5, imageInput: 8, imageOutput: 30, pricingNote: 'Image token billing; resolution and quality affect the cost.' },
  'gpt-image-2.5-sunburst': { label: 'GPT Image 2.5 Sunburst', provider: 'OpenAI', family: 'GPT Image', api: 'openai', modality: 'image', input: 5, imageInput: 8, imageOutput: 30, pricingNote: 'Image token billing; resolution and quality affect the cost.' },
  'gemini-3.1-flash-image': { label: 'Gemini 3.1 Flash Image', provider: 'Google Cloud', family: 'Gemini', api: 'google-image', modality: 'image', region: 'global', input: 0.5, cachedInput: 0.05, output: 3, imageOutput: 60, requiresCheck: true, pricingNote: '1K image generation and edits with reference pictures. Live check required.' },
  'gemini-3-pro-image': { label: 'Gemini 3 Pro Image', provider: 'Google Cloud', family: 'Gemini', api: 'google-image', modality: 'image', region: 'global', input: 2, cachedInput: 0.2, output: 12, imageOutput: 120, requiresCheck: true, pricingNote: '1K image generation and edits with reference pictures. Live check required.' },
  'gpt-realtime-2.1-mini': { label: 'GPT Realtime 2.1 Mini', provider: 'OpenAI', family: 'GPT Realtime', api: 'openai', modality: 'voice', pricingNote: 'Audio and text token billing.' },
  'gpt-realtime-2.1': { label: 'GPT Realtime 2.1', provider: 'OpenAI', family: 'GPT Realtime', api: 'openai', modality: 'voice', requiresCheck: true, pricingNote: 'Audio and text token billing. Live check required.' },
  'gpt-audio-1.5': { label: 'GPT Audio 1.5', provider: 'OpenAI', family: 'GPT Audio', api: 'openai', modality: 'voice', requiredKey: 'openai', requiresCheck: true, input: 2.5, output: 10, audioInput: 32, audioOutput: 64, pricingNote: 'Recorded speech with selectable voices and delivery directions. Audio and text token billing; live check required.' },
  'gemini-3.8-flash-tts': { label: 'Gemini 3.8 Flash TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, input: 1, audioOutput: 18, pricingNote: 'Recorded speech with Google voices using the managed Cloud connection. Live check required.' },
  'gemini-3.8-flash-lite-tts': { label: 'Gemini 3.8 Flash Lite TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, input: 1, audioOutput: 12, pricingNote: 'Recorded speech with Google voices. List prices shown before promotional credits; live check required.' },
  'gemini-3.1-flash-tts-preview': { label: 'Gemini 3.1 Flash TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, preview: true, input: 1, audioOutput: 20, pricingNote: 'Preview recorded-speech model with Google voices. Live check required.' },
  'gemini-2.5-flash-tts': { label: 'Gemini 2.5 Flash TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, input: 0.5, audioOutput: 10, pricingNote: 'Recorded speech with Google voices using the managed Cloud connection. Live check required.' },
  'gemini-2.5-flash-lite-preview-tts': { label: 'Gemini 2.5 Flash Lite TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, preview: true, input: 0.5, audioOutput: 10, pricingNote: 'Preview recorded-speech model with Google voices. Live check required.' },
  'gemini-2.5-pro-tts': { label: 'Gemini 2.5 Pro TTS', provider: 'Google Cloud', family: 'Gemini TTS', api: 'google-speech', modality: 'voice', region: 'global', requiresCheck: true, input: 1, audioOutput: 20, pricingNote: 'Recorded speech with Google voices using the managed Cloud connection. Live check required.' },
  'eleven_v4': { label: 'Eleven v4', provider: 'ElevenLabs', family: 'Eleven Voice', api: 'elevenlabs', modality: 'voice', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses an ElevenLabs voice and your saved key.' },
  'eleven_v3': { label: 'Eleven v3', provider: 'ElevenLabs', family: 'Eleven Voice', api: 'elevenlabs', modality: 'voice', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses an ElevenLabs voice and your saved key.' },
  'eleven_multilingual_v2': { label: 'Eleven Multilingual v2', provider: 'ElevenLabs', family: 'Eleven Voice', api: 'elevenlabs', modality: 'voice', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses an ElevenLabs voice and your saved key.' },
  'eleven_flash_v2_5': { label: 'Eleven Flash v2.5', provider: 'ElevenLabs', family: 'Eleven Voice', api: 'elevenlabs', modality: 'voice', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses an ElevenLabs voice and your saved key.' },
  'eleven_flash_v2': { label: 'Eleven Flash v2', provider: 'ElevenLabs', family: 'Eleven Voice', api: 'elevenlabs', modality: 'voice', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'English-only speech using an ElevenLabs voice and your saved key. Live check required.' },
  'gpt-4o-transcribe-diarize': { label: 'GPT 4o Transcribe with speakers', provider: 'OpenAI', family: 'GPT Transcribe', api: 'openai', modality: 'transcription', deprecated: true, pricingNote: 'Transcription with speaker labels. Closes on 26 February 2027.' },
  'gpt-4o-mini-transcribe': { label: 'GPT 4o Mini Transcribe', provider: 'OpenAI', family: 'GPT Transcribe', api: 'openai', modality: 'transcription', deprecated: true, pricingNote: 'Learner conversation transcription. Closes on 26 February 2027.' },
  'gpt-4o-transcribe': { label: 'GPT 4o Transcribe', provider: 'OpenAI', family: 'GPT Transcribe', api: 'openai', modality: 'transcription', requiresCheck: true, deprecated: true, pricingNote: 'Learner conversation transcription. Closes on 26 February 2027.' },
  'gpt-transcribe': { label: 'GPT Transcribe', provider: 'OpenAI', family: 'GPT Transcribe', api: 'openai', modality: 'transcription', requiresCheck: true, pricingNote: 'Learner conversation transcription, sold by the minute. No speaker labels or word times, so not for recordings. Live check required.' },
  'scribe_v2': { label: 'Scribe v2', provider: 'ElevenLabs', family: 'Scribe', api: 'elevenlabs', modality: 'transcription', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses your ElevenLabs plan and saved key.' },
  'scribe_v3': { label: 'Scribe v3', provider: 'ElevenLabs', family: 'Scribe', api: 'elevenlabs', modality: 'transcription', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses your ElevenLabs plan and saved key.' },
  'lyria-3-clip-preview': { label: 'Lyria 3 Clip', provider: 'Google AI Studio', family: 'Lyria', api: 'google-music', modality: 'music', pricingNote: '30-second songs using the existing Google music connection.' },
  'lyria-3.5': { label: 'Lyria 3.5', provider: 'Google AI Studio', family: 'Lyria', api: 'google-music', modality: 'music', pricingNote: 'Longer songs using the existing Google music connection.' },
  'music_v1': { label: 'Eleven Music v1', provider: 'ElevenLabs', family: 'Eleven Music', api: 'elevenlabs', modality: 'music', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses your ElevenLabs plan and saved key.' },
  'music_v2': { label: 'Eleven Music v2', provider: 'ElevenLabs', family: 'Eleven Music', api: 'elevenlabs', modality: 'music', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses your ElevenLabs plan and saved key.' },
  'music_v2_5': { label: 'Eleven Music v2.5', provider: 'ElevenLabs', family: 'Eleven Music', api: 'elevenlabs', modality: 'music', requiredKey: 'elevenlabs', requiresCheck: true, pricingNote: 'Uses your ElevenLabs plan and saved key.' },
};
export const ALL_MODELS = { ...TEXT_MODELS, ...MEDIA_MODELS };

// Job name → model. A job left out uses the model its caller asks for.
// Keep on Sol: work where a mistake reaches learners or the teacher relies on it being right.
// Candidates for Terra are marked; move one only when its side-by-side result says so.
export const JOB_MODEL = {
  // Making lessons and tasks
  outline: 'gpt-6.1-sol',
  plan: 'gpt-6.1-sol',
  activities: 'gpt-6.1-sol',
  lesson_revision: 'gpt-6.1-sol',
  review: 'gpt-6.1-sol',
  editorial_repair: 'gpt-6.1-sol',
  research: 'gpt-6.1-sol',
  research_review: 'gpt-6.1-sol',
  task_keys: 'gpt-6.1-sol',
  // Importing
  rebuild: 'gpt-6.1-sol',
  importRepair: 'gpt-6.1-sol',
  importSenseCheck: 'gpt-6.1-sol',
  importKinds: 'gpt-6.1-sol', // candidate: Terra
  importPictureCheck: 'gpt-6.1-sol', // test both: needs reliable picture reading
  // Pictures
  image_search: 'gpt-6.1-sol', // candidate: Terra
  image_review: 'gpt-6.1-sol', // test both
  // Lesson tools
  task_edit: 'gpt-6.1-sol', // candidate: Terra
  resource_adapt: 'gpt-6.1-sol',
  task_ideas: 'gpt-6.1-sol', // candidate: Terra
  paper_instruction: 'gpt-6.1-sol', // candidate: Terra; short rewrite of one instruction
  lesson_plan_draft: 'gpt-6.1-sol', // the default the other lesson tools run on; fills the empty places in a lesson plan, which the teacher checks
  flashcard_drafts: 'gpt-6.1-sol', // the default the other lesson tools run on; short chunks the teacher checks
  survey_themes: 'gpt-6.1-sol', // candidate: Terra; sorts a survey's written answers, which the teacher checks
  survey_translate: 'gpt-6.1-terra', // candidate: Luna; a survey's lines in another language, which the teacher checks one by one
  survey_answers: 'gpt-6-luna', // short written answers into the teacher's language, many at a time, so the smallest model does it
  typing_suggestion: 'gpt-6-luna', // the next few words as a teacher writes: it has to be quick, and it costs next to nothing
  task_interaction: 'gpt-6-luna', // chooses one of three ways to do a task and says why in a sentence, so the smallest model does it
  task_suggestions: 'gpt-6-luna', // three short ideas while an empty task is being looked at, so it has to be quick; the task itself is made by the job activities
  voice_note_check: 'gpt-6-luna', // one misheard word in a voice note: only the unsure words are looked at, and code decides what counts, so the smallest model does it
  // Around the suite
  teaching_definition: 'gpt-6.1-sol', // candidate: Terra
  classroom_game: 'gpt-6.1-sol', // candidate: Terra
  learningReport: 'gpt-6.1-sol', // candidate: Terra
  song_lyrics: 'gpt-6.1-sol', // candidate: Terra
  teaching_dialogue: 'gpt-6.1-sol', // candidate: Terra
  messy_script: 'gpt-6.1-sol', // rewrites a calm script as real talk; checked in code, with a version made in code behind it
  classroom_video_plan: 'gpt-6.1-sol', // candidate: Terra
  speaking_feedback: 'gpt-6.1-sol', // test both
  speaking_marks: 'gpt-6.1-sol', // test both; suggests a mark for each criterion, which the teacher can change
  writing_feedback: 'gpt-6.1-sol', // test both; a draft the teacher reads, changes and gives
  pronunciation_wording: 'gpt-6.1-sol', // candidate: Terra; says points the rules chose in simpler words, and is checked
  linguistics_analysis: 'gpt-6.1-sol', // test both
  cantonese_phrase: 'gpt-6.1-sol', // the owner's own Cantonese phrases: spoken Cantonese, its Jyutping and the meaning, checked in code
  cantonese_replies: 'gpt-6.1-sol', // what people would say back to one of those phrases, checked in code in the same way
  schwa_answer: 'gpt-6.1-terra', // chooses one of our answers, or writes three short sentences from the facts it is sent, so the smaller model does it
};

export const AI_ACTION_GROUPS = [
  { id: 'lessons', label: 'Task and lesson creation' },
  { id: 'imports', label: 'Resource imports' },
  { id: 'pictures', label: 'Picture selection and review' },
  { id: 'tools', label: 'Lesson tools' },
  { id: 'suite', label: 'Across the suite' },
  { id: 'image_generation', label: 'Image generation and editing' },
  { id: 'audio', label: 'Voice and transcription' },
  { id: 'music', label: 'Music and songs' },
];
const actions = [
  ['outline', 'Lesson outline', 'Create the initial lesson sequence.', 'lessons'],
  ['plan', 'Full lesson plan', 'Expand an approved outline into teaching procedures.', 'lessons'],
  ['activities', 'Lesson activities', 'Create learner tasks and lesson materials.', 'lessons'],
  ['lesson_revision', 'Lesson revision', 'Revise a lesson while preserving its structure.', 'lessons'],
  ['review', 'Lesson quality review', 'Check teaching materials before they are used.', 'lessons'],
  ['editorial_repair', 'Lesson corrections', 'Apply corrections found in the lesson review.', 'lessons'],
  ['research', 'Source research', 'Turn retrieved sources into lesson evidence.', 'lessons'],
  ['research_review', 'Research review', 'Check the evidence and source claims.', 'lessons'],
  ['task_keys', 'Answer keys', 'Prepare answers and assessment criteria.', 'lessons'],
  ['rebuild', 'Resource import', 'Convert an uploaded resource into editable tasks.', 'imports'],
  ['importRepair', 'Import corrections', 'Repair imported task structure and content.', 'imports'],
  ['importSenseCheck', 'Import quality review', 'Check imported tasks against source pages.', 'imports'],
  ['importKinds', 'Import task types', 'Identify the task types in a source resource.', 'imports'],
  ['importPictureCheck', 'Import picture review', 'Check pictures and visual task references.', 'imports'],
  ['image_search', 'Picture search planning', 'Prepare search descriptions for lesson pictures.', 'pictures'],
  ['image_review', 'Picture suitability', 'Check whether a picture fits the task.', 'pictures'],
  ['task_edit', 'Task editing', 'Edit an individual teaching task.', 'tools'],
  ['resource_adapt', 'Resource adaptation', 'Adapt a resource for a class or language level.', 'tools'],
  ['task_ideas', 'Task ideas', 'Suggest classroom task ideas.', 'tools'],
  ['paper_instruction', 'Paper instructions', 'Rewrite a task instruction for the printed worksheet.', 'tools'],
  ['typing_suggestion', 'Predictive typing', 'Suggest the next few words as a teacher writes, for teachers who have turned it on.', 'tools'],
  ['task_suggestions', 'Task suggestions', 'Suggest what an empty task could be, from the tasks around it.', 'tools'],
  ['task_interaction', 'Interaction', 'Choose whether learners do a task on their own, in groups or as a class, when the teacher hasn’t.', 'tools'],
  ['lesson_plan_draft', 'Lesson plan suggestions', 'Suggest aims, times, problems and a language analysis for the empty places in a lesson plan.', 'tools'],
  ['survey_themes', 'Survey themes', 'Sort the written answers to a survey question into themes, for the teacher to check.', 'tools'],
  ['survey_translate', 'Survey languages', 'Draft a survey in another language, for the teacher to check.', 'tools'],
  ['survey_answers', 'Survey answers translated', 'Translate what people write in a survey into the teacher’s language.', 'tools'],
  ['flashcard_drafts', 'Flashcard drafts', 'Draft flashcards as chunks, with meanings, examples and picture searches, for the teacher to check.', 'tools'],
  ['teaching_definition', 'Teaching definitions', 'Explain teaching and language terminology.', 'suite'],
  ['classroom_game', 'Classroom games', 'Create content for classroom games.', 'suite'],
  ['learningReport', 'Learning reports', 'Summarise available learner evidence.', 'suite'],
  ['song_lyrics', 'Song lyrics', 'Write lyrics for teaching songs.', 'music'],
  ['teaching_dialogue', 'Teaching dialogues', 'Write dialogue scripts for recordings.', 'suite'],
  ['messy_script', 'Fast and messy scripts', 'Rewrite a calm listening script as real, messy talk with the same facts.', 'suite'],
  ['classroom_video_plan', 'Video planning', 'Prepare the script and scene plan for a video.', 'suite'],
  ['speaking_feedback', 'Speaking feedback', 'Provide feedback on recorded speaking tasks.', 'suite'],
  ['speaking_marks', 'Speaking marks', 'Suggest a mark for each criterion after a conversation.', 'suite'],
  ['writing_feedback', 'Writing feedback', 'Draft feedback on a learner’s writing for the teacher to check.', 'suite'],
  ['pronunciation_wording', 'Pronunciation feedback wording', 'Say the points our rules chose in simple words. It can’t add a point.', 'suite'],
  ['linguistics_analysis', 'Linguistics analysis', 'Analyse language for teaching and learning.', 'suite'],
  ['voice_note_check', 'Misheard words in voice notes', 'Look at the words of a voice note that the transcription wasn’t sure of, and suggest a word that sounds the same and fits.', 'suite'],
  ['cantonese_replies', 'Cantonese replies', 'Suggest what people would say back to one of the owner’s phrases.', 'suite'],
  ['cantonese_phrase', 'Cantonese phrases', 'Write the owner’s phrases in spoken Cantonese, with Jyutping and the meaning.', 'suite'],
  ['schwa_answer', 'Schwa’s answers', 'Answer a teacher’s question about ELT Suite: choose one of our written answers, or write a short one from our own help facts.', 'suite'],
];
const imageActions = new Set(['rebuild', 'importRepair', 'importSenseCheck', 'importKinds', 'importPictureCheck', 'image_review']);
const reviewActions = new Set(['review', 'editorial_repair', 'lesson_revision', 'research_review', 'importSenseCheck', 'importPictureCheck']);
// Jobs whose output a teacher hands to learners: making, checking and correcting
// tasks and lessons. Another model runs one of these only once it has passed the
// side-by-side test for that job (scripts/ai-compare.mjs: no worse in at least 90%
// of blind pairs, never wrong where the default was right, and faster). Record
// each pass here with its date and result; until then the job stays on its
// default model, whatever route was saved.
// Jobs that only ever work on a whole lesson (the lesson assistant). Super Admin → AI routing does
// not offer a slower model for them, and a slower route saved before is set aside when they run.
export const WHOLE_LESSON_ACTIONS = new Set(['outline', 'plan', 'lesson_revision']);
// Jobs that make a single task in one place and a whole lesson in another. A slower model saved
// for one of these makes single tasks; whole lessons run on the job's default.
export const SHARED_LESSON_ACTIONS = new Set(['activities', 'review', 'editorial_repair']);
export const GATED_ACTIONS = new Set(['activities', 'review', 'editorial_repair', 'task_edit', 'task_keys']);
export const PROVEN_MODELS = {
  // activities: [{ model: 'example-model', tested: 'YYYY-MM-DD', result: '93% no worse, 0 regressions, faster' }],
};
export const TEXT_ACTIONS = actions.map(([id, label, detail, group]) => ({
  id, label, detail, group, modality: 'text', defaultModel: JOB_MODEL[id],
  defaultReasoningEffort: reviewActions.has(id) ? 'medium' : ['typing_suggestion', 'task_interaction', 'task_suggestions', 'voice_note_check'].includes(id) ? 'none' : 'low',
  ...(GATED_ACTIONS.has(id) ? { gated: true } : {}),
  ...(WHOLE_LESSON_ACTIONS.has(id) ? { wholeLesson: true } : SHARED_LESSON_ACTIONS.has(id) ? { tasksOnlyOnSlow: true } : {}),
  // DeepSeek image token accounting has not been verified for this integration.
  // Keep visual jobs on adapters with a preflight token budget for pictures.
  // Read when asked, so a recorded pass takes effect without other changes.
  get models() {
    const compatible = Object.keys(TEXT_MODELS).filter(model => !imageActions.has(id) || (TEXT_MODELS[model].supportsImages && TEXT_MODELS[model].family !== 'DeepSeek'));
    if (!GATED_ACTIONS.has(id)) return compatible;
    const proven = new Set([JOB_MODEL[id] ?? DEFAULT_TEXT_MODEL, ...(PROVEN_MODELS[id] ?? []).map(entry => entry.model)]);
    return compatible.filter(model => proven.has(model));
  },
}));

// A route saved before a job was gated (or for a model that has not passed its
// test) is set aside, with its thinking level, so the job runs on its default.
// The stored settings are not changed. The same goes for a model that is about to close.
export function provenRouting(settings = {}, now = Date.now()) {
  const routes = { ...(settings?.routes ?? {}) }, thinking = { ...(settings?.thinking ?? {}) };
  for (const action of TEXT_ACTIONS) {
    if (Object.hasOwn(routes, action.id) && (isClosing(routes[action.id], now) || action.gated && !action.models.includes(routes[action.id]))) {
      delete routes[action.id];
      delete thinking[action.id];
    }
  }
  return { routes, thinking };
}
const imageModels = Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].modality === 'image');
export const MEDIA_ACTIONS = [
  ...[
    ['lesson_image', 'Lesson illustrations', 'Generate illustrations and fallback pictures for lessons.', 'gpt-image-2.5-flare'],
    ['brief_image', 'Pictures for a task', 'Make the picture a task has a place for.', 'gpt-image-2.5-sunburst'],
    ['definition_image', 'Definition pictures', 'Generate visual examples for teaching definitions.', 'gpt-image-2.5-sunburst'],
    ['video_character_image', 'Video character pictures', 'Create character reference pictures for videos.', 'gpt-image-2.5-sunburst'],
    ['import_picture', 'Imported picture recreation', 'Recreate illustrations from imported source pages.', 'gpt-image-2.5-flare'],
  ].map(([id, label, detail, defaultModel]) => ({ id, label, detail, defaultModel, group: 'image_generation', modality: 'image', models: [...imageModels] })),
  { id: 'recording_speech', label: 'Voice generation', detail: 'Perform teaching scripts as spoken recordings.', group: 'audio', modality: 'voice', defaultModel: 'gpt-realtime-2.1-mini', models: Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].modality === 'voice') },
  { id: 'lesson_speech', label: 'Automatic lesson recordings', detail: 'Create lesson listening audio and verify the spoken words against the approved script.', group: 'audio', modality: 'voice', defaultModel: 'gpt-realtime-2.1-mini', models: Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].modality === 'voice' && ['OpenAI', 'ElevenLabs'].includes(MEDIA_MODELS[id].provider)) },
  // Not a model that talks with people as the default: it may answer the words instead of reading them.
  { id: 'spoken_words', label: 'AI voice', detail: 'Read aloud words, sentences and documents: IPA, dictation, flashcards, minigames, definitions and Read aloud. Each sound is checked, then kept and used again.', group: 'audio', modality: 'voice', defaultModel: 'gemini-3.8-flash-tts', models: Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].modality === 'voice') },
  // Forced by a closing model, with no side-by-side result: GPT 4o Transcribe with speakers closes on 26 February 2027, and
  // OpenAI's newer models give no speakers and no times (written 29 December 2026). Scribe v2 already writes voice notes.
  { id: 'recording_transcription', label: 'Recording transcription', detail: 'Transcribe recordings with speaker labels.', group: 'audio', modality: 'transcription', defaultModel: 'scribe_v2', models: ['scribe_v2', 'scribe_v3', 'gpt-4o-transcribe-diarize'] },
  { id: 'voice_note_transcription', label: 'Voice notes in messages', detail: 'Write down voice notes in the language spoken, with a time for each word.', group: 'audio', modality: 'transcription', defaultModel: 'scribe_v2', models: ['scribe_v2', 'scribe_v3', 'gpt-4o-transcribe-diarize'] },
  { id: 'speaking_conversation', label: 'Learner speaking conversations', detail: 'Respond to learners in live speaking practice.', group: 'audio', modality: 'voice', defaultModel: 'gpt-realtime-2.1-mini', models: ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'] },
  // Forced by a closing model, with no side-by-side result: both older models close on 26 February 2027, so from 19 February
  // this job runs on GPT Transcribe (written 29 December 2026). Until then a super admin can choose it and try it.
  // Not GPT Live Transcribe: OpenAI's reference says it turns off turn detection, and without that our partner would never
  // know when the learner has finished speaking.
  { id: 'speaking_transcription', label: 'Learner conversation transcripts', detail: 'Transcribe the learner during live speaking practice.', group: 'audio', modality: 'transcription', defaultModel: 'gpt-4o-mini-transcribe', laterModel: 'gpt-transcribe', models: ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe', 'gpt-transcribe'] },
  { id: 'song_music_clip', label: 'Short teaching songs', detail: 'Compose a 30-second teaching song.', group: 'music', modality: 'music', defaultModel: 'lyria-3-clip-preview', models: ['lyria-3-clip-preview', 'music_v1', 'music_v2', 'music_v2_5'] },
  { id: 'song_music_full', label: 'Full teaching songs', detail: 'Compose a longer teaching song.', group: 'music', modality: 'music', defaultModel: 'lyria-3.5', models: ['lyria-3.5', 'music_v1', 'music_v2', 'music_v2_5'] },
];
// `laterModel` is the default once the first one is about to close. Read when asked, so every place that shows or uses a
// default agrees on the day.
for (const action of MEDIA_ACTIONS) if (action.laterModel) {
  const first = action.defaultModel, later = action.laterModel;
  delete action.laterModel;
  Object.defineProperty(action, 'defaultModelAt', { value: now => (isClosing(first, now) ? later : first) });
  Object.defineProperty(action, 'defaultModel', { enumerable: true, get: () => action.defaultModelAt(Date.now()) });
}
export const AI_ACTIONS = [...TEXT_ACTIONS, ...MEDIA_ACTIONS];
/** The model a job runs on when nobody has chosen one. */
export const defaultModelAt = (action, now = Date.now()) => action.defaultModelAt?.(now) ?? action.defaultModel ?? DEFAULT_TEXT_MODEL;

/** The jobs as AI models shows them: without the models that are about to close, and with the saved choice our server had to
 *  set aside for that reason. `routes` are the saved ones, untouched. */
export function actionsNow(routes = {}, now = Date.now()) {
  return AI_ACTIONS.map(action => {
    const saved = Object.hasOwn(routes ?? {}, action.id) ? routes[action.id] : undefined, first = defaultModelAt(action, now);
    return { ...action, defaultModel: first, models: action.models.filter(model => !isClosing(model, now)), ...(isClosing(saved, now) && action.models.includes(saved) ? { setAside: saved } : {}) };
  });
}

/** The models in use that close, or are only promised, within a month, soonest first, for the notice in Super Admin. For each
 *  job: whether a super admin chose the model, and what the job runs on afterwards (nothing when there is no other). */
export function closingSoon(routes = {}, now = Date.now()) {
  const found = new Map();
  for (const action of AI_ACTIONS) {
    const own = Object.hasOwn(routes ?? {}, action.id) && action.models.includes(routes[action.id]);
    const model = own ? routes[action.id] : defaultModelAt(action, now), dates = closingOf(model);
    if (!dates || (dates.closesAt ?? dates.promisedUntil) - now > CLOSING_NOTICE_DAYS * 864e5) continue;
    const after = defaultModelAt(action, dates.stopsUsingAt ?? now);
    if (!found.has(model)) found.set(model, { model, label: ALL_MODELS[model].label, ...dates, jobs: [] });
    found.get(model).jobs.push({ id: action.id, label: action.label, saved: own, next: after === model ? null : ALL_MODELS[after].label });
  }
  return [...found.values()].sort((a, b) => (a.closesAt ?? a.promisedUntil) - (b.closesAt ?? b.promisedUntil));
}

export function modelFor(name, requested, routes = {}) {
  const action = TEXT_ACTIONS.find(action => action.id === name);
  const saved = action && Object.hasOwn(routes ?? {}, name) ? routes[name] : undefined;
  if (saved !== undefined && !action.models.includes(saved)) throw Error('The saved AI model route is invalid.');
  const chosen = saved ?? action?.defaultModel ?? requested ?? DEFAULT_TEXT_MODEL;
  if (!Object.hasOwn(TEXT_MODELS, chosen)) throw Error('The AI model is not supported.');
  return chosen;
}

// For a whole lesson (generate with scope 'lesson'), a job routed to a slower model runs on its
// default instead, with the default's thinking level. Single tasks keep the saved route.
export function lessonRouting(name, settings = {}) {
  const { routes, thinking } = provenRouting(settings);
  if (Object.hasOwn(routes, name) && SLOW_TEXT_MODELS.has(routes[name])) { delete routes[name]; delete thinking[name]; }
  return { routes, thinking };
}

export function reasoningFor(name, model, thinking = {}) {
  const entry = Object.hasOwn(TEXT_MODELS, model) ? TEXT_MODELS[model] : null;
  if (!entry) throw Error('The AI model is not supported.');
  const action = TEXT_ACTIONS.find(action => action.id === name);
  const saved = action && Object.hasOwn(thinking ?? {}, name) ? thinking[name] : undefined;
  if (saved !== undefined) {
    if (typeof saved !== 'string' || !entry.reasoningEfforts.includes(saved)) throw Error('The saved thinking level is not supported by this model.');
    return saved;
  }
  const preferred = action?.defaultReasoningEffort ?? 'low';
  return entry.reasoningEfforts.includes(preferred) ? preferred : entry.defaultReasoningEffort;
}

// A model that is about to close is never picked, even when a super admin saved it: the job runs on its default.
export function mediaModelFor(name, requested, routes = {}, now = Date.now()) {
  const action = MEDIA_ACTIONS.find(action => action.id === name);
  if (!action) throw Error('The media action is not supported.');
  const saved = Object.hasOwn(routes ?? {}, name) ? routes[name] : undefined;
  // Preserve the recording model used by existing automatic lesson audio until
  // an administrator explicitly saves its separate route. Google TTS does not
  // return an independently verified transcript, so it cannot be inherited.
  const inherited = name === 'lesson_speech' && saved === undefined && action.models.includes(routes?.recording_speech) ? routes.recording_speech : undefined;
  const own = saved ?? inherited;
  const chosen = own && action.models.includes(own) && isClosing(own, now) ? defaultModelAt(action, now) : own ?? defaultModelAt(action, now) ?? requested;
  if (!action.models.includes(chosen) || !Object.hasOwn(MEDIA_MODELS, chosen) || saved === null) throw Error('The saved media model route is invalid.');
  return chosen;
}
