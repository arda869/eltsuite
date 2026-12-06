# Reference-informed content guidance

## Maintainer boundary

This document describes product decisions, not a runtime prompt or a research catalogue. Private research records, source identities and evidence locators remain outside the repository and deployed application. Research coverage is limited to the material actually inspected; no exhaustive review or classroom validation is implied.

The runtime receives only manually distilled, original teaching principles. See [AI guidance maintenance](ai-guidance-maintenance.md) for the source-free export boundary and checks.

## Original editorial decisions

Application-owned guidance contains abstract, original principles only. Do not include private source titles, authors, publishers, editions, identifiers, URLs, file paths, page references, excerpts or distinctive example content. Do not connect private research documents as a production retrieval corpus. Renaming characters is not an acceptable originality strategy. This boundary is distinct from lesson materials a teacher intentionally supplies and public factual sources whose required attribution must be preserved.

Language generation and advisory review share these expectations:

1. Give learners a reason to engage with input; successive encounters have distinct purposes.
2. Adjust input, support and response demands to the level, age and literacy context.
3. Integrate useful pronunciation work with perception, production and communication.
4. Keep spoken comparison as brief numbered prompts; use native reading blocks and related subtasks.
5. Differentiate access and challenge within an aim, with a teacher decision about when to use support.
6. Make homework workable independently and use fresh retrieval practice.
7. Keep keys, monitoring guidance and feedback procedures private and concrete.
8. Never claim unavailable media exists.

Teacher-training generation uses its own practical, experiential standard: experience/observe, analyse decisions, create or rehearse, evaluate evidence and plan a next attempt. Feedback focuses on learner response and a small number of actionable priorities. Current examination requirements require current verification.

## Classroom recollections

The planning switch defaults off. When on, teachers load recent submitted writing from the current class and select up to five responses. Only server-reloaded selections and display names enter generation. Messages, portfolio narratives, files, unsubmitted drafts and other classes are excluded. Teachers should choose suitable low-stakes details and review outputs before sharing. The model is instructed to omit sensitive details and never treat an answer as verified biography. This instruction is not an infallible content filter.

Turning the switch off stops new retrieval; it does not redact previously generated or approved material. No option is persisted as an account-wide default.

## Validation and limits

Request-level tests verify that originality and the appropriate language/trainer guidance reach outline, plan, activity and review calls. Memory tests cover default-off no-read behaviour, bounded rich-text extraction, submitted-writing selection and server-side ID filtering. These are prompt and integration checks, not evidence that every generated lesson meets the standard. Teacher review remains necessary; no fine-tuning or guaranteed plagiarism detection is claimed.

## Age and receptive-input guidance

The guidance separates age, literacy and English proficiency. Written analysis alone does not verify a recording's accent, delivery or audio quality. Historical factual or safety advice is not adopted as current authority.

Original guidance covers genre/purpose, textual coherence, adult relevance at beginner level, natural spoken exchanges, processing load, transferable receptive micro-skills and evidence-supported questions. It distinguishes exposure from a model for production. CLIL and cultural tasks must supply essential background, avoid stereotypes and identify facts needing verification. No private research passage, scenario or exercise is included in runtime guidance.

Teen guidance adds age-respectful contexts, meaning and sound before recall, manageable rehearsal and optional personalisation. School-age assessment guidance checks taught constructs, unscored examples, marks, keys and genuinely comparable parallel forms. Existing pre-reader oral/pointing routes remain separate.

These age and receptive-input standards apply to language outline, plan, activities and advisory review. Teacher-training and Teaching Coach retain their distinct scopes. The newer material-quality guidance also provides concise, scope-specific trainer and coaching checks; it does not turn those requests into language lessons. The outline-only instruction still takes precedence: full texts and scripts belong in later material stages. Request-level tests exercise each age group and scope; they verify delivery of instructions, not the pedagogical quality of model output. No model fine-tuning is performed.

## Teacher feedback incorporated into generation

Learner instructions must name a concrete action and the information to find; methodological rationale stays private. Writing needs a recognisable genre, audience and purpose. Note-taking cannot be specified only as abstract grammatical categories. Separate changes of action into subtasks and independent messages into their own input boxes.

Native conversion now supports interactive definitions, compact short answers, categorisation, inline short choices, image groups and two-column tasks. Long writing fields remain for extended production. This does not yet constitute support for every editor tool; the broader tool catalogue requires additional contracts and validation.

The brief starts with a learning objective and context, with add/remove controls for further objectives. Legacy topics remain readable but are optional. Material references display titles. Activity review shows one selected activity at a time.

Media assets are generated in background jobs and saved before creation in Classes is permitted. Images use original prompts; audio uses explicit speaker turns and rejects a detected transcript mismatch. Completed takes are checkpointed for retries. Audio is labelled AI-generated. Teacher review of images and recordings remains necessary. Reservations share the existing monthly budget and conservatively retain reserved spend even when a provider failure leaves usage uncertain. No automatic paid retry occurs.

Current limits: four images/eight assets per lesson, two assets per task, twelve turns/4,000 characters per recording. Existing saved activities without media remain usable. These are bounded implementation limits, not teaching standards.

## Material-quality update (6 December 2026)

The source-free guidance in `functions/ai/material-guidance.js` adds checks for listener responsibility, meaningful use of gathered information, target-language bypasses, reciprocal private-role information, contextual grammar, phrase-level vocabulary and productive retrieval. It also strengthens responsive dialogue, objective-specific feedback, input-dependent comprehension questions, role-specific visual access and evidence limits.

Apply these checks to the requested task, not as a compulsory lesson template. Controlled practice remains appropriate for accuracy and rehearsal. Preserve the teacher's brief, approved sequence, native output format and the narrower scope of outlines, ideas and text edits. The existing editorial review and repair gate remains in place. Generated materials still need teacher review; successful checks do not establish learning gains.
