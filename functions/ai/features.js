export const AI_FEATURES = [
 ['lessonOutline','Lesson outlines',12],['lessonPlan','Lesson plans and reviews',12],['lessonActivities','Lesson activities',12],['materialImport','Material imports',12],
 ['coach','Learning reports',12],['speech','Voice generation',100],['transcription','Transcription',100],['dialogue','Dialogue drafts',30],
 ['lyrics','Lyric drafts',10],['song','Songs',3],['videoPlan','Video plans',10],['videoScene','Video scenes',24],['videoImage','Video reference images',10],
 ['designerImage','Definition pictures',10],['definitions','Teaching definitions',30],['paperInstructions','Paper instructions',60],['flashcards','Flashcard drafts',30],['surveyThemes','Survey themes',20],['surveyLanguages','Survey translations',60],['surveyAnswers','Survey answers translated (40 answers each)',200],['typing','Predictive typing with AI (25 suggestions each)',12],['taskInteraction','Interaction chosen for a task',150],['taskSuggestions','Suggestions for an empty task',60],['linguistics','Applied linguistics analysis',12],
 ['lessonImage','Lesson images',12],['lessonAudio','Lesson recordings',12],['speakingPractice','Speaking conversations',10],['speakingFeedback','Speaking feedback',10],['writingFeedback','Writing feedback',120],['pronunciation','Pronunciation suggestions',120],['schwa','Schwa’s answers',30],
 ['aiRoutingCheck','AI model connection checks',20,true],['voiceNotes','Voice notes written down',40,true],['videoConvert','Videos made into MP4',40,true],['spokenWords','AI voice for words and sentences',800,true],['cantonese','Cantonese practice',400,true]
].map(([id,label,defaultLimit,internal])=>({id,label,defaultLimit,...(internal?{internal:true}:{})}));
// Features that are gone. Nothing uses them now, but allowances, release states and costs saved while they were
// here still name them: those stay readable and can be saved again, so one never stops the others working.
export const RETIRED_AI_FEATURES = [{id:'help',label:'AI help (removed)',internal:true}];
