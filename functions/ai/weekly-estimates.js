import {calculateCost} from '../costs/pricing.js';
// What one job typically costs us: the calls it makes, with realistic sizes, at the prices in costs/pricing.js.
// The most a job can take from a teacher's week is this figure, so each one sits a little above the middle: about
// one job in four should cost more than it says, and we carry the difference.
//
// Sizes are tokens. Where they come from: the instructions and the answer format we send are in the code, so their
// size is measured (four characters to a token). What the teacher adds and what the model writes back, with its
// thinking, are judged from the limits and the shape of each answer. Prompt caching isn't counted: it only makes a
// job cheaper. `sure` says how far to trust a figure: 'good' (the provider sells it by the piece or the minute),
// 'fair' (most of it is measured), 'rough' (mostly judged). scripts/ai-estimates.mjs works all of it out again from
// what was really spent; put its figures here when there are enough jobs.
const SOL='gpt-6.1-sol',TERRA='gpt-6.1-terra',LUNA='gpt-6-luna';
const text=(textInput,textOutput,model=SOL)=>[model,{textInput,textOutput}];
// A picture: low quality is about 300 tokens of picture, medium at 1536 × 1024 about 1,600.
const picture=(imageOutput,textInput=300,model='gpt-image-2.5-flare')=>[model,{textInput,imageOutput}];
// Our recording voice speaks about 14 characters a second and is billed 20 tokens for each second.
const VOICE='gpt-realtime-2.1-mini';
export const AI_JOBS={
 lessonOutline:{feature:'lessonOutline',kind:'Lesson plans',label:'Lesson outline',sure:'fair',why:'Reading up on the topic, then the outline.',calls:[text(9000,1500),text(11000,2500)]},
 lessonPlan:{feature:'lessonPlan',kind:'Lesson plans',label:'Lesson plan',sure:'fair',why:'The plan, a check of it, and corrections about half the time.',calls:[text(14000,7000),text(13000,1500),text(7000,2500)]},
 lessonPlanGaps:{feature:'lessonPlan',kind:'Lesson plans',label:'Filling in a lesson plan',sure:'fair',why:'One short call.',calls:[text(4500,2500)]},
 lessonTasks:{feature:'lessonActivities',kind:'Tasks',label:'All the tasks of a lesson',sure:'rough',why:'Every task in one long call, a check, and corrections about half the time.',calls:[text(26000,15000),text(26000,2000),text(14000,4000)]},
 taskMake:{feature:'lessonActivities',kind:'Tasks',label:'A task',sure:'fair',why:'One call. The instructions and the format of the likely kinds of question are about 20,000 tokens. The short call is for the odd question that code can’t put right. Each more task asked for adds what is written.',calls:[text(21500,4500),text(1500,500)],per:{unit:'more task',calls:[text(0,3500)]}},
 taskEdit:{feature:'lessonActivities',kind:'Tasks',label:'Changing a task',sure:'fair',why:'One short call.',calls:[text(5000,2000)]},
 taskAnswers:{feature:'lessonActivities',kind:'Tasks',label:'Finding answers',sure:'fair',why:'One short call.',calls:[text(6000,1800)]},
 taskIdeas:{feature:'lessonActivities',kind:'Tasks',label:'Two ideas for a task',sure:'fair',why:'The task writer’s instructions, and a short answer.',calls:[text(14000,900)]},
 adapt:{feature:'lessonActivities',kind:'Tasks',label:'Adapting a Resource Hub activity',sure:'fair',why:'One call.',calls:[text(5000,3000)]},
 quiz:{feature:'lessonActivities',kind:'Quizzes and games',label:'Quiz or game questions',sure:'fair',why:'One call.',calls:[text(2000,2800)]},
 importTask:{feature:'materialImport',kind:'Imports',label:'Importing a task',sure:'fair',why:'The answer format and instructions are about 37,000 tokens, then the page and a check against it.',calls:[text(41000,5500),text(9000,1300)]},
 importLesson:{feature:'materialImport',kind:'Imports',label:'Importing a whole lesson',sure:'rough',why:'As one task, with more pages, more written and a check for each part.',calls:[text(7000,300),text(46000,14000),text(26000,4000)]},
 importPicture:{feature:'lessonImage',kind:'Pictures',label:'Drawing a picture from an import again',sure:'rough',why:'The page is sent with it, and one in three is drawn twice.',calls:[['gpt-image-2.5-flare',{textInput:400,imageInput:2200,imageOutput:400}],text(4500,600)]},
 taskPicture:{feature:'lessonImage',kind:'Pictures',label:'A picture that comes with a task',sure:'fair',why:'A small picture and a look at it, sometimes twice.',calls:[picture(400,900),text(3500,500)]},
 picture:{feature:'lessonImage',kind:'Pictures',label:'A picture',sure:'fair',why:'Medium quality, 1536 × 1024.',calls:[picture(1600,500,'gpt-image-2.5-sunburst')]},
 designerImage:{feature:'designerImage',kind:'Pictures',label:'A picture for a definition',sure:'fair',why:'A small picture.',calls:[picture(300,300,'gpt-image-2.5-sunburst')]},
 videoImage:{feature:'videoImage',kind:'Videos',label:'A picture for a video',sure:'fair',why:'Medium quality.',calls:[picture(1600,900,'gpt-image-2.5-sunburst')]},
 definitions:{feature:'definitions',kind:'Definitions and flashcards',label:'A definition',sure:'fair',why:'One short call.',calls:[text(2200,900)]},
 paperInstructions:{feature:'paperInstructions',kind:'Tasks',label:'An instruction for paper',sure:'good',why:'A sentence in, a sentence out.',calls:[text(1300,200)]},
 typing:{feature:'typing',kind:'Predictive typing',label:'25 typing suggestions',sure:'fair',why:'A short prompt and a few words back, 25 times. They are held and settled together (typing.js).',calls:[text(25*600,25*30,LUNA)]},
 flashcards:{feature:'flashcards',kind:'Definitions and flashcards',label:'A set of flashcards',sure:'fair',why:'One call.',calls:[text(1600,2600)]},
 surveyThemes:{feature:'surveyThemes',kind:'Surveys',label:'Themes in the answers to a survey question',sure:'rough',why:'One call; it reads up to 400 answers.',calls:[text(9000,2200)]},
 surveyLanguages:{feature:'surveyLanguages',kind:'Surveys',label:'Survey lines in another language',sure:'rough',why:'One call for each 60 lines or so; an ordinary survey is one or two.',calls:[text(3200,3600,TERRA)]},
 surveyAnswers:{feature:'surveyAnswers',kind:'Surveys',label:'Survey answers translated',sure:'rough',why:'One call for up to 40 written answers. It starts by itself when people write in another language.',calls:[text(3200,3200,LUNA)]},
 linguistics:{feature:'linguistics',kind:'Language analysis',label:'A language analysis',sure:'rough',why:'One call; the examples can be long.',calls:[text(6000,2500)]},
 coach:{feature:'coach',kind:'Reports on learners',label:'A report on how learners did',sure:'rough',why:'Up to 300 answers are read.',calls:[text(12000,1800)]},
 writingFeedback:{feature:'writingFeedback',kind:'Feedback on writing',label:'Feedback on a piece of writing',sure:'fair',why:'One call; one in five is asked again.',calls:[text(3600,2500)]},
 pronunciation:{feature:'pronunciation',kind:'Feedback on speaking',label:'Feedback on pronunciation',sure:'rough',why:'Half a minute of listening and a few sentences.',calls:[['azure-pronunciation',{audioSeconds:30}],text(900,300)]},
 speakingFeedback:{feature:'speakingFeedback',kind:'Feedback on speaking',label:'Feedback on a conversation',sure:'fair',why:'One call, or two with marks.',calls:[text(4000,1800)]},
 speakingPractice:{feature:'speakingPractice',kind:'Speaking practice',label:'A speaking conversation',sure:'rough',why:'The learner speaks for half the time and the AI for most of the rest. What was said before is heard again each turn.',calls:[[VOICE,{textInput:1500}]],per:{unit:'second',calls:[[VOICE,{audioInput:7,audioCached:60,audioOutput:8.5,textOutput:2}],['gpt-transcribe',{audioSeconds:0.5}]]}},
 speech:{feature:'speech',kind:'Recordings',label:'A line said aloud',sure:'fair',why:'20 tokens a second, 14 characters a second.',calls:[[VOICE,{textInput:250,audioOutput:20}]],per:{unit:'character',calls:[[VOICE,{textInput:0.25,audioOutput:20/14}]]}},
 lessonAudio:{feature:'lessonAudio',kind:'Recordings',label:'A recording that comes with a task',sure:'fair',why:'Its lines said one by one.',calls:[[VOICE,{textInput:2500}]],per:{unit:'character',calls:[[VOICE,{textInput:0.25,audioOutput:20/14}]]}},
 transcription:{feature:'transcription',kind:'Recordings',label:'Writing down a recording',sure:'good',why:'Sold by the minute.',calls:[],per:{unit:'second',calls:[['scribe_v2',{audioSeconds:1}]]}},
 dialogue:{feature:'dialogue',kind:'Recordings',label:'A script for a listening',sure:'fair',why:'One call.',calls:[text(1800,1800)]},
 messyScript:{feature:'dialogue',kind:'Recordings',label:'A script for fast talk',sure:'fair',why:'One call, and a second about half the time.',calls:[text(4000,3000)]},
 lyrics:{feature:'lyrics',kind:'Songs',label:'Song lyrics',sure:'fair',why:'One short call.',calls:[text(1500,1300)]},
 song:{feature:'song',kind:'Songs',label:'A song of up to three minutes',sure:'good',why:'Sold by the song.',calls:[['lyria-3.5',{songs:1}]]},
 songShort:{feature:'song',kind:'Songs',label:'A song of 30 seconds',sure:'good',why:'Sold by the song.',calls:[['lyria-3-clip-preview',{songs:1}]]},
 videoPlan:{feature:'videoPlan',kind:'Videos',label:'A plan for a video',sure:'fair',why:'One call.',calls:[text(3500,3000)]},
 videoScene:{feature:'videoScene',kind:'Videos',label:'A video scene',sure:'good',why:'Sold by the second.',calls:[],per:{unit:'second',calls:[['gen4.5',{videoSeconds:1}]]}},
};
// The job a feature stands for when its caller doesn't say which.
export const FEATURE_JOB={...Object.fromEntries(Object.entries(AI_JOBS).map(([id,job])=>[job.feature,id])),
 lessonActivities:'taskMake',materialImport:'importTask',lessonImage:'picture',lessonPlan:'lessonPlan',song:'song',dialogue:'dialogue'};
const sum=calls=>calls.reduce((total,[model,usage])=>{
 const {costMicroUsd}=calculateCost(model,usage);
 if(costMicroUsd===null)throw Error(`No price for ${model}.`);
 return total+costMicroUsd;
},0);
// One second or one character is a few millionths of a dollar, so it is worked out for a thousand.
const rate=per=>per?sum(per.calls.map(([model,usage])=>[model,Object.fromEntries(Object.entries(usage).map(([k,v])=>[k,v*1000]))]))/1000:0;
export const JOB_RATES=Object.fromEntries(Object.entries(AI_JOBS).map(([id,job])=>[id,{base:sum(job.calls),unit:rate(job.per)}]));
/** What a job is expected to cost, in millionths of a dollar. `size` is its seconds or its characters. */
export function estimateMicroUsd(job,size=0) {
 const r=Object.hasOwn(JOB_RATES,job)?JOB_RATES[job]:null;if(!r)throw Error('This AI job has no estimate.');
 return Math.max(1,Math.ceil(r.base+r.unit*(Number.isFinite(size)&&size>0?size:0)));
}
