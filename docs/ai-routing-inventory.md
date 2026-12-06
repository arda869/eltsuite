# AI routing inventory

Audited 6 December 2026 against application provider calls. The routing catalogue contains 42 selectable actions and 35 model identifiers. Existing defaults are retained until a super admin saves a change.

## Connections

| Connection | Authentication | Uses |
| --- | --- | --- |
| Direct OpenAI | Editable saved OpenAI API key | Text, images, speech, transcription and live learner conversations |
| Direct Claude | Editable saved Anthropic API key | Text, reasoning and source picture analysis |
| Google Cloud | Attached runtime service account | Gemini text and images; managed DeepSeek Flash variants |
| Direct DeepSeek | Editable saved DeepSeek API key | Flash and V4 Pro text generation |
| ElevenLabs | Editable saved ElevenLabs API key | Voice, recording transcription and music |
| Google AI Studio | Editable saved Google API key | Lyria short and full songs |
| Runway | Editable saved Runway API key | Existing video rendering where enabled |

All six API key connections expose add, replace, delete and check controls. Saved key values are never returned to the browser. Running functions read the current saved key on each request, so replacement does not require deployment and deletion cannot fall back to an old bound key. Google Cloud uses its runtime identity rather than an API key.

Google AI Studio music and Google Cloud inference are separate connections. OpenAI and Anthropic requests go directly to their respective APIs. A saved key does not override provider account, region or model access restrictions; connection and model checks report those failures. Models requiring an access check cannot be saved until their own check passes. Changing a credential invalidates checks made with its previous version.

## Thinking controls

Compatible text models have a separate styled thinking selector. The displayed selection is the saved effective setting or the action's current default. Model and thinking changes are saved atomically and read from the same snapshot. Unsupported settings cannot be saved. Media actions do not display a text reasoning control.

OpenAI options include GPT 6.2 Astra, GPT 6.2 Sol, GPT 6.1 Sol, GPT 6.1 Terra and GPT 6 Luna. Direct Claude includes Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Higher-priced text models use lower input/output limits to preserve the existing spending allowance. Claude Fable requires Anthropic's 30-day retention policy; its model note makes that visible before selection.

## Task and lesson creation

| Action | Default | Compatible choices |
| --- | --- | --- |
| Lesson outline (`outline`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Full lesson plan (`plan`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson activities (`activities`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson revision (`lesson_revision`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson quality review (`review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Lesson corrections (`editorial_repair`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Source research (`research`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Research review (`research_review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Answer keys (`task_keys`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Resource imports

| Action | Default | Compatible choices |
| --- | --- | --- |
| Resource import (`rebuild`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import corrections (`importRepair`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import quality review (`importSenseCheck`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import task types (`importKinds`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |
| Import picture review (`importPictureCheck`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |

## Picture selection and review

| Action | Default | Compatible choices |
| --- | --- | --- |
| Picture search planning (`image_search`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Picture suitability (`image_review`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: Gemini 3.1 Pro |

## Lesson tools

| Action | Default | Compatible choices |
| --- | --- | --- |
| Task editing (`task_edit`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Resource adaptation (`resource_adapt`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Task ideas (`task_ideas`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Across the suite

| Action | Default | Compatible choices |
| --- | --- | --- |
| Help assistant (`help_selection`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Teaching definitions (`teaching_definition`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Classroom games (`classroom_game`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Learning reports (`learningReport`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Teaching dialogues (`teaching_dialogue`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Video planning (`classroom_video_plan`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Teaching coach (`teaching_coach`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Speaking feedback (`speaking_feedback`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
| Linguistics analysis (`linguistics_analysis`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |

## Image generation and editing

| Action | Default | Compatible choices |
| --- | --- | --- |
| Lesson illustrations (`lesson_image`) | GPT Image 2.5 Flare | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| SuiteScript pictures (`brief_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Definition pictures (`definition_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Designer pictures (`designer_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Designer picture edits (`designer_image_edit`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Video character pictures (`video_character_image`) | GPT Image 2.5 Sunburst | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |
| Imported picture recreation (`import_picture`) | GPT Image 2.5 Flare | OpenAI: GPT Image 2.5 Flare; OpenAI: GPT Image 2.5 Sunburst; Google Cloud: Gemini 3.1 Flash Image; Google Cloud: Gemini 3 Pro Image |

## Voice and transcription

| Action | Default | Compatible choices |
| --- | --- | --- |
| Voice generation (`recording_speech`) | GPT Realtime 2.1 Mini | OpenAI: GPT Realtime 2.1 Mini; OpenAI: GPT Realtime 2.1; ElevenLabs: Eleven v4; ElevenLabs: Eleven v3; ElevenLabs: Eleven Multilingual v2; ElevenLabs: Eleven Flash v2.5 |
| Recording transcription (`recording_transcription`) | GPT 4o Transcribe with speakers | OpenAI: GPT 4o Transcribe with speakers; ElevenLabs: Scribe v2; ElevenLabs: Scribe v3 |
| Learner speaking conversations (`speaking_conversation`) | GPT Realtime 2.1 Mini | OpenAI: GPT Realtime 2.1 Mini; OpenAI: GPT Realtime 2.1 |
| Learner conversation transcripts (`speaking_transcription`) | GPT 4o Mini Transcribe | OpenAI: GPT 4o Mini Transcribe; OpenAI: GPT 4o Transcribe |

## Music and songs

| Action | Default | Compatible choices |
| --- | --- | --- |
| Song lyrics (`song_lyrics`) | GPT 6.1 Sol | OpenAI: GPT 6.1 Sol; OpenAI: GPT 6.1 Terra; OpenAI: GPT 6.2 Astra; OpenAI: GPT 6.2 Sol; OpenAI: GPT 6 Luna; Anthropic: Claude Fable 5.2; Anthropic: Claude Opus 5.5; Anthropic: Claude Sonnet 5.5; Anthropic: Claude Haiku 5.5; Google Cloud: Gemini 3 Flash; Google Cloud: DeepSeek V4.1 Flash 1017; Google Cloud: Gemini 3.1 Pro; Google Cloud: DeepSeek V4.1 Flash; DeepSeek: DeepSeek V4.1 Flash 1017; DeepSeek: DeepSeek V4 Pro 0813 |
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
