# Maintaining AI material guidance

## Production boundary

Private research supports editorial decisions; it is not a production retrieval corpus. Keep research records and their provenance outside this repository, deployed files and provider requests. The application uses only reviewed, source-free principles written directly into static runtime modules. This is prompt guidance, not model training or fine-tuning.

Never copy a research authoring prompt, source dossier or retrieval instruction into production. In particular, a research workflow that asks for source IDs or evidence citations must not become an application prompt. Do not copy source titles, author names, publishers, editions, ISBNs, source IDs, URLs, file paths, page locators, excerpts or distinctive exercises into runtime guidance, schemas, examples, attachments or request metadata. Telling a model to hide provenance after receiving it does not satisfy this boundary.

This document is for maintainers. Do not append repository documentation to provider instructions. Runtime guidance is imported explicitly from code; there is no live Knowledge Hub retrieval.

## Runtime responsibilities

Material creation, editing and review use the established pedagogy and action contracts from `c27978d541d348719a5bca7de714df6f6f004aaa` (2 December 2026), the last release ancestor before 5 December in Hong Kong. Those contracts were unchanged between that baseline and the pre-refresh release on 6 December. The broad 2,614-word addition introduced by PR #407 has been removed from these requests following a reported task-design regression. The original listening sequence has also been restored. Source-neutral wording and the independent privacy boundary remain.

`functions/ai/material-guidance.js` now selects only the narrow feature guidance below. Do not reintroduce the broad material or trainer block merely to increase coverage. Compare real output against the established behaviour first.

| Request | Guidance scope |
| --- | --- |
| Outline and task ideas | Established concise outline or idea contracts. No new general material-guidance block. |
| Plan and activities | Established pedagogy, supported components and the approved sequence, audience and aim. |
| Review, editorial repair and lesson revision | Established editorial checks and repair boundaries. No new general material-guidance block. |
| Task text edit | Established permitted-field editing contract, preserving structure and unrelated material. |
| Resource adaptation | Established adaptation contract and teacher request. |
| Answer keys | Use the narrow answer-validity and evidence checks; do not redesign the lesson. |
| Teaching Coach | Use concise, conversational, evidence-focused checks without producing an unsolicited full lesson or assessing the teacher globally. |
| Teacher training | Established trainer-session standard. No new broad trainer block; do not treat teaching expertise as English proficiency. |
| Dialogue creation | Use concise checks for responsive turns, appropriate register, natural follow-ups and a listening purpose within the dialogue request. Do not add full lesson stages. |
| Contextual definitions | Match the intended sense, learner level and surrounding sentence. Keep the definition, example and optional model consistent; do not add a lesson or unsupported claims. |
| Classroom games | Preserve the selected game rules, item format and answer contract. Check useful target practice, plausible distractors, clear answers and shortcuts that would allow winning without the intended language. |
| Lyrics | Preserve the requested song format and constraints. Use meaningful, original chunks and natural language rather than an unrelated word list; do not add lesson-generation requirements. |
| Speaking feedback | Match the teacher's focus and the evidence available. Transcript-based feedback cannot judge unheard pronunciation, accent, pace or audio quality. |
| Realtime speaking partner | Respond to the learner's actual contribution with relevant follow-ups, clarification or repair. Preserve the existing role, time, turn and correction contract. |
| Faithful import or rebuild | Preserve the dedicated import contract. Do not add the material-generation guidance to a task whose purpose is faithful reconstruction. |

The provider rejects reserved internal research containers before request capture, token counting or provider transmission. `functions/ai/guidance-boundary.js` is a fail-closed structural check, not a universal text redactor or a detector of every possible source title. The primary protection is that production never loads private research records. Do not bypass the boundary by embedding those records in ordinary text fields.

Teacher-provided lesson content and legitimate public factual sources remain separate. Preserve required public-source attribution and existing lesson references. Do not indiscriminately remove every title, URL, citation or source ID from a teacher's material.

The historical coverage record in [AI guidance coverage](ai-guidance-coverage.md) identifies the withdrawn broad addition and the retained narrow features. It is not a claim that all listed principles currently reach every material request.

## Adding a new finding

1. Read the current private evidence and identify its scope, limitations and whether it is observation, interpretation or an editorial proposal. Keep that audit in the private research workspace.
2. Write an original, general teaching principle without provenance or distinctive example content. Include when it applies and avoid turning a useful option into a compulsory method.
3. Add it to the appropriate static runtime guidance subset. Keep narrower action instructions, teacher choices, native schemas and available capabilities intact.
4. Review every new string and fixture for source identities, locators, excerpts and research retrieval instructions. Do not place private source names in test fixtures; use synthetic sentinel data for boundary tests.
5. Run the affected request-level tests, including `node --test test/ai/*.test.mjs`. Verify that permitted public attribution survives and prohibited private metadata stops before transmission.
6. Before changing production guidance, compare representative generated materials against the established baseline using the same model/version, reasoning level, brief and output contract. Inspect task design and rendered learner materials, not only valid JSON. Record concrete defects and teacher corrections without claiming broader effectiveness. Include a requested multistage reading lesson, a standalone task, a targeted edit and a role-based communicative activity. Software tests alone cannot approve a pedagogical change.
7. Update the guidance version and these maintainer notes when behaviour changes. Keep private provenance outside code, release notes and production telemetry.

## Behavioural evaluation cases

| Case | What to inspect |
| --- | --- |
| Pairwork with a chart | The listener needs the information and uses it to decide, compare, reconstruct or respond. Filling cells alone is not sufficient evidence of communication. |
| Target-language activity | Try the shortest natural reply, pointing, copying and reading the model unchanged. Check both questioner and responder demands; do not claim spontaneous production when the form is supplied. |
| Grammar in context | Meaning, time relationships, roles, register and valid alternatives support the target. A command to use a tense cannot repair a context that makes it unnecessary. |
| Vocabulary retrieval | Distinguish recognition from recall. Useful phrases and collocations receive another purposeful use when durable learning is the aim. |
| Reading or listening | Answers depend on the actual input. Text difficulty and task demands are assessed separately; outside knowledge or matching identical words must not accidentally replace the intended skill. |
| Dialogue | Turns respond to each other with meaningful follow-ups, clarification or repair. Avoid disconnected speeches and artificial errors. |
| Private-role visual task | Each role sees only its own information, including in accessible text. Shared anchors agree, essential facts exist and the listener has an observable response. |
| Feedback | Corrections match the teacher's chosen focus and task purpose. Normal informal language is not automatically treated as wrong. |
| Media-dependent task | Required assets are present and usable, or an honest executable alternative is supplied. A script does not prove a recording's accent, pace or sound quality. |
| Completion and keys | Solve fixed answers independently; check alternatives, role balance, contradictions, rules, output space and final rendered legibility. |
| Contextual definition and model | The definition fits the sense in the supplied sentence. Examples and models demonstrate that same sense at the requested level without circular wording or invented facts. |
| Classroom quiz | The correct answer is defensible and distractors are plausible. Option length, repeated wording, answer order or game mechanics must not let learners bypass the intended knowledge or language. |
| Lyrics | Useful chunks carry a coherent meaning and fit the requested context. Repetition supports purposeful recall; it does not turn the output into a disconnected word list. |
| Speaking feedback from text | Ground observations in the transcript. Do not infer mispronunciation, accent, delivery speed or sound quality from text alone. |

Deterministic tests establish software behaviour and guidance delivery, not pedagogical quality. Simulations can expose functional defects but cannot establish enjoyment, classroom timing, learning gains or user approval. Turn counts are participation estimates, not duration or quality scores. Keep editorial and teacher review. Standalone creation now includes a paid completeness review using the saved review route, with at most one repair and a further review. Each call is reserved and recorded; this is not a free evaluation step.

## Standalone lesson verification, 6 December 2026

A live 60-minute IELTS Academic Reading comparison used GPT 6.1 Sol at Low for activities and Medium for review. The rendered result contained a complete 695-word passage in paragraphs A–G, all seven requested stages, three guided examples, twelve independent judgements and a fresh exit check. Generation and review recorded a combined calculated provider cost of $0.1405. This confirms that the expanded standalone contract can produce complete material; it does not establish quality across models.

Independent review still found four concrete defects: a True/False/Not Given cycle repeated four times; an avoidably ambiguous claim about completed testing where the passage proposed a future trial; teacher procedures that asked learners to answer before feedback while the native example elements already displayed answers; and manual item numbers that duplicated native numbering. The standalone creation and completion-review contracts now address those specific defects. The shared historical pedagogy remains unchanged. Verify new real output before treating these instruction changes as effective.

A later production trial produced a 675-word A–G passage, all seven requested stages, twelve independent judgements with four answers of each type, defensible evidence and a complete private key. The recorded sequence was GPT 6.1 Sol creation, GPT 6.1 Sol review, DeepSeek Pro editorial repair, then GPT 6.1 Sol review. Its four calls totalled $0.217168 in recorded calculated/estimated costs, not an invoice reconciliation. Independent inspection confirmed the earlier four defects were resolved. The lesson was applied and reloaded; learner preview began with the lead-in, before the passage, and kept teacher answers private. The user's original DeepSeek creation/review routes were restored after this comparison.

This later trial also exposed two narrower issues: speaking timers had assigned the entire stage duration to each partner, and one guided example rehearsed an independent item's answer-bearing fact. Standalone guidance now distinguishes two individual turns (`pairs=true`) from a single shared countdown (`pairs=false`), requires the whole activity to fit its stage, and asks for independent claims not already answered in guided practice. The saved sample's three shared discussion timers were corrected to `pairs=false` and persisted after reload. These are output checks grounded in observed defects, not a replacement for the established pedagogy or a claim of universal teaching quality.

A subsequent live DeepSeek Pro request used the same brief with the saved lesson supplied as existing task context, so it was not a controlled model comparison. Initial generation returned after 186 seconds, with recorded usage, but its structural repair exceeded the old request-size guard before another provider call was made. The failed generation and its known initial cost remained recorded; the saved lesson was unchanged. The direct DeepSeek input ceiling is now 250,000 conservative bytes/tokens instead of 150,000, using both verified peak input and output rates. The 24,000-token output cap, $0.44 reservation per call and existing monthly allowance remain unchanged. At the maximum allowance, Pro costs at most $0.42504 and Flash $0.10380 using the [official peak rates checked on 6 December 2026](https://api-docs.deepseek.com/quick_start/pricing/). Changed or unreviewed direct model prices fail closed; other providers retain their previous limits. No source tasks, instructions or candidate content are dropped. Regression fixtures exercise initial, structural repair and editorial repair payloads over the former size boundary.

The next live DeepSeek trial confirmed that larger initial and structural-repair requests reached the provider and returned with known usage. Its final rejection was the text constraint on the first subtask's first question explanation; the preceding trial's initial diagnostic identified that question's answer field. Diagnostics do not retain the rejected values, so they cannot establish whether a value was blank, the wrong type or too long. The existing single repair now receives the actual schema-owned string bounds and checks the whole candidate for the same requirement. Standalone instructions explicitly require both fields on every question: open questions use possible responses or response criteria, with a brief rationale or feedback explanation, never a claimed single correct opinion. Current validation remains unchanged. Schema expansion tests verify that compaction preserves the actual standalone bounds, including shared schema-node aliases, rather than assuming the base question constant applies.

Further live checks on build `1796566752023` separated provider failures from teaching quality. DeepSeek Pro at High reached the 300-second generation limit without returning usage. At Low it returned a completed response after 260.6 seconds, but the response failed the output schema, before any teaching review. Its 22,069 output tokens included 16,011 reasoning tokens; the cost ledger retained $0.12407 at estimated peak rates. Neither run establishes lesson quality. The adapter now retains verified usage and a schema-only failure diagnostic, and permits the existing single structural repair for complete parsed JSON. Invalid JSON, transport failures and refusals do not receive this repair.

A subsequent GPT 6.1 Sol run returned its first draft in 102.1 seconds, but its structural repair reached the old 90-second limit. Structural repairs now have up to 180 seconds. These changes do not relax schemas or accept failed drafts. Private diagnostics contain only a rule and schema path, never the generated material or unexpected field names.

Full standalone creation and differentiation have a bounded 900-second total deadline: up to 600 seconds for initial generation, 180 seconds for structural repair, and 120 seconds reserved for completeness review. An editorial repair can use at most 180 seconds of the remaining time while reserving 120 seconds for its final review; it is skipped when insufficient time remains. The callable runtime is 960 seconds and the standalone browser timeout is 930 seconds. Existing Class workflows retain their 510-second deadline, and standalone edits and answer keys retain their shorter budget. This timeout extension leaves token limits, provider-call reservations, retry counts and monthly limits unchanged; the separate direct DeepSeek input adjustment is described above. Waiting longer can increase infrastructure usage and occupies an existing concurrency slot.

This extension follows the measured slow responses and the documented platform limits: [Firebase callable timeouts](https://firebase.google.com/docs/functions/manage-functions#set_timeout_and_memory_allocation) permit up to 3600 seconds and require a matching [client timeout](https://firebase.google.com/docs/functions/callable#set_a_client_timeout); [DeepSeek keep-alives](https://api-docs.deepseek.com/quick_start/rate_limit/) can precede inference. A longer allowance does not guarantee provider completion. Persisted deadlines allow interrupted jobs to expire after the server timeout plus a grace period. Expiry retains unknown cost reservations, and a late worker cannot publish over an expired job.
