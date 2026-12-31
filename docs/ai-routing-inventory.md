# AI routing inventory

Audited 6 December 2026 against application provider calls. The routing catalogue contains 46 selectable actions and 43 model identifiers. Existing defaults are retained until a super admin saves a change.

## Connections

| Connection | Authentication | Uses |
| --- | --- | --- |
| Direct OpenAI | Editable saved OpenAI API key | Text, images, speech, transcription and live learner conversations |
| Direct Claude | Editable saved Anthropic API key | Text, reasoning and source picture analysis |
| Google Cloud | Attached runtime service account | Gemini text, images and six speech models; managed DeepSeek Flash variants |
| Direct DeepSeek | Editable saved DeepSeek API key | Flash and V4 Pro text generation |
| ElevenLabs | Editable saved ElevenLabs API key | Voice, recording transcription and music |
| Google AI Studio | Editable saved Google API key | Lyria short and full songs through the Gemini API |
| Runway | Editable saved Runway API key | Existing video rendering where enabled |
| Microsoft Azure Speech | Editable saved Speech key and its region | Suggested feedback on pronunciation recordings, where it is switched on |

All seven API key connections expose add, replace, delete and check controls. Saved key values are never returned to the browser. Running functions read the current saved key on each request, so replacement does not require deployment and deletion cannot fall back to an old bound key. Google Cloud uses its runtime identity rather than an API key.

Google AI Studio music and Google Cloud inference are separate connections. OpenAI and Anthropic requests go directly to their respective APIs. A saved key does not override provider account, region or model access restrictions; connection and model checks report those failures. Models requiring an access check cannot be saved until their own check passes. Changing a credential invalidates checks made with its previous version.

## Thinking controls

Compatible text models have a separate styled thinking selector. The displayed selection is the saved effective setting or the action's current default. Model and thinking changes are saved atomically and read from the same snapshot. Unsupported settings cannot be saved. Media actions do not display a text reasoning control.

OpenAI options include GPT 6.2 Astra, GPT 6.2 Sol, GPT 6.1 Sol, GPT 6.1 Terra and GPT 6 Luna. Direct Claude includes Fable 5.2, Opus 5.6, Opus 5.5, Sonnet 5.6, Sonnet 5.5 and Haiku 5.5. Higher-priced text models use lower input/output limits to preserve the existing spending allowance. Claude Fable and Claude Opus 5.6 require Anthropic's 30-day retention policy; their model notes make that visible before selection.

## Task and lesson creation

| Action | Default | Compatible choices |
| --- | --- | --- |
| Lesson outline (`outline`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Full lesson plan (`plan`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson activities (`activities`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson revision (`lesson_revision`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson quality review (`review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson corrections (`editorial_repair`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Source research (`research`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Research review (`research_review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Answer keys (`task_keys`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Resource imports

| Action | Default | Compatible choices |
| --- | --- | --- |
| Resource import (`rebuild`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import corrections (`importRepair`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import quality review (`importSenseCheck`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import task types (`importKinds`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import picture review (`importPictureCheck`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |

## Picture selection and review

| Action | Default | Compatible choices |
| --- | --- | --- |
| Picture search planning (`image_search`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Picture suitability (`image_review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |

## Lesson tools

| Action | Default | Compatible choices |
| --- | --- | --- |
| Task editing (`task_edit`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Resource adaptation (`resource_adapt`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Task ideas (`task_ideas`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Across the suite

| Action | Default | Compatible choices |
| --- | --- | --- |
| Teaching definitions (`teaching_definition`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Classroom games (`classroom_game`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Learning reports (`learningReport`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Teaching dialogues (`teaching_dialogue`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Video planning (`classroom_video_plan`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Speaking feedback (`speaking_feedback`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Pronunciation feedback wording (`pronunciation_wording`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Linguistics analysis (`linguistics_analysis`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Schwa’s answers (`schwa_answer`) | GPT 6.1 Terra | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Image generation and editing

| Action | Default | Compatible choices |
| --- | --- | --- |
| Lesson illustrations (`lesson_image`) | GPT Image 2.5 Flare | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Pictures for a task (`brief_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Definition pictures (`definition_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Video character pictures (`video_character_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Imported picture recreation (`import_picture`) | GPT Image 2.5 Flare | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |

## Voice and transcription

| Action | Default | Compatible choices |
| --- | --- | --- |
| Voice generation (`recording_speech`) | GPT Realtime 2.1 Mini | OpenAI: GPT Realtime 2.1 Mini; OpenAI: GPT Realtime 2.1; OpenAI: GPT Audio 1.5; Google Cloud: Gemini 3.8 Flash TTS; Google Cloud: Gemini 3.8 Flash Lite TTS; Google Cloud: Gemini 3.1 Flash TTS; Google Cloud: Gemini 2.5 Flash TTS; Google Cloud: Gemini 2.5 Flash Lite TTS; Google Cloud: Gemini 2.5 Pro TTS; ElevenLabs: Eleven v4; ElevenLabs: Eleven v3; ElevenLabs: Eleven Multilingual v2; ElevenLabs: Eleven Flash v2.5; ElevenLabs: Eleven Flash v2 |
| Automatic lesson recordings (`lesson_speech`) | GPT Realtime 2.1 Mini | OpenAI: GPT Realtime 2.1 Mini; OpenAI: GPT Realtime 2.1; OpenAI: GPT Audio 1.5; ElevenLabs: Eleven v4; ElevenLabs: Eleven v3; ElevenLabs: Eleven Multilingual v2; ElevenLabs: Eleven Flash v2.5; ElevenLabs: Eleven Flash v2 |
| Recording transcription (`recording_transcription`) | Scribe v2 | ElevenLabs: Scribe v2; ElevenLabs: Scribe v3; OpenAI: GPT 4o Transcribe with speakers, until 19 February 2027 |
| Learner speaking conversations (`speaking_conversation`) | GPT Realtime 2.1 Mini | OpenAI: GPT Realtime 2.1 Mini; OpenAI: GPT Realtime 2.1 |
| Learner conversation transcripts (`speaking_transcription`) | GPT 4o Mini Transcribe, and GPT Transcribe from 19 February 2027 | OpenAI: GPT 4o Mini Transcribe; OpenAI: GPT 4o Transcribe; OpenAI: GPT Transcribe |

## Music and songs

| Action | Default | Compatible choices |
| --- | --- | --- |
| Song lyrics (`song_lyrics`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.6; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.6; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Short teaching songs (`song_music_clip`) | Lyria 3 Clip | Google AI Studio: Lyria 3 Clip; ElevenLabs: Eleven Music v1; ElevenLabs: Eleven Music v2; ElevenLabs: Eleven Music v2.5 |
| Full teaching songs (`song_music_full`) | Lyria 3.5 | Google AI Studio: Lyria 3.5; ElevenLabs: Eleven Music v1; ElevenLabs: Eleven Music v2; ElevenLabs: Eleven Music v2.5 |

## Fixed AI services

These integrations are listed in Super Admin but do not expose interchangeable models.

| Service | Model | Execution |
| --- | --- | --- |
| Existing video rendering | Runway Gen 4.5 | Runway API; existing feature availability is preserved |
| Song vocal separation | HTDemucs FT | Server CPU using a pinned ONNX model; song audio is not sent to Hugging Face |
| Uploaded document OCR | Tesseract English | Browser processing using bundled recognition assets |

## Audit boundary

The audit covered server calls to OpenAI, Anthropic, DeepSeek, ElevenLabs, Google Cloud, Google AI Studio and Runway, plus local model integrations. Model discovery, voice catalogues, pricing checks and token counting support those actions rather than being separate teacher actions. Reference lookups such as dictionaries, image search and corpus services are not generative AI model routes.

Models are chosen on the server. Teacher requests cannot supply arbitrary endpoints or bypass the compatible model list. Image and audio jobs pin their selected models before reserving costs. Learner conversations persist both the realtime model and transcription model for usage accounting.

The two legacy learner transcription models remain available with provider retirement notices; they are not substituted during this release. Existing video and corpus feature flags are preserved during deployment. The release excludes the held health build and unrelated pull requests.

## Trial visibility and recording boundaries

Every compatible provider and model can be browsed before credentials are added. Missing keys and unchecked models remain visible; saving an unavailable model is blocked. Provider browsing alone never changes the live route. Every implemented model has a bounded, billed connection check, including existing defaults. Check results are shown separately from legacy readiness.

Google's current song APIs use Lyria 3 Clip and Lyria 3.5. Gemini text models can write lyrics. Google Cloud speech adds six Gemini TTS variants; direct OpenAI adds GPT Audio 1.5, and ElevenLabs adds English-only Flash v2. Retiring OpenAI /audio/speech models and ElevenLabs dialogue-only model contracts are not offered as interchangeable recording adapters.

Teacher-reviewed voice generation and automatic lesson recordings have separate routes. Automatic lesson recordings retain exact transcript matching and 24kHz audio checks; Google audio-only TTS is offered in teacher-reviewed recording editors. Existing automatic recording choices are inherited and preserved atomically when the manual voice route changes. A successful Save changes applies to the next new provider request; active calls, saved recordings and ongoing learner conversations retain their captured model.

## Cost database and Excel analysis

AI Cost Intelligence records provider calls and application generation outcomes separately. New records include exact routing action, requested and returned model, actual sent thinking effort, observed reasoning-token count without double billing, latency, usage flags, unit quantities and historical rate snapshots. Legacy trial calls now pass through the same cost tracker and spending guards. No prompts, transcripts, audio, reasoning text or credentials enter this dataset.

The dashboard includes provider, model, action and date breakdowns. Complete Excel exports cover selected dates or all recorded history independently of the latest 100 display rows and 10,000-call report limit. Pagination pins calls and linked generations to a single Firestore read snapshot. The export includes Calls, Generations, Usage units, Summary, catalogues, Current rates, Read me and Data dictionary sheets; large exports split into numbered workbooks and one complete summary in a ZIP. Failed or expired downloads do not produce partial files. Missing historical fields and unavailable provider billing usage remain unknown; calculated and estimated costs are not invoice-confirmed.
