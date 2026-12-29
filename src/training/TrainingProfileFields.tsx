import { DateField } from '../components/DateField';
import { NSelect } from '../components/Select';
import { AutoTextarea } from '../ai/AutoTextarea';
import '../ai/assistant.css';
export type TrainingProfile={programme:string;stage:string;experience:string;goals:string;context:string;focus:string;examDate:string};
export const TRAINING_PROGRAMMES=['CELTA','Delta Module 1','Delta Module 2','Delta Module 3','TESOL','CertTESOL','TKT','Pre-service training','In-service training','Custom'];
export const defaultTrainingProfile:TrainingProfile={programme:'CELTA',stage:'Pre-service',experience:'New to teaching',goals:'',context:'',focus:'',examDate:''};
/** What a training class without a course says in its place. */
export const NO_COURSE='Teacher training';
/** A class keeps its course where a language class keeps its level: a level it had before, or no course, is not a course. */
export const courseName=(level?:string|null)=>!level||level===NO_COURSE||/^(pre-)?[abc][12]\+?(\s*[-–/]\s*[abc][12]\+?)?$/i.test(level.trim())?'':level;
export function profileFromClass(profile:TrainingProfile|undefined|null,level='') {
 if(profile) return profile;
 const course=courseName(level);
 const programme=TRAINING_PROGRAMMES.find(p=>p.toLowerCase()===course.toLowerCase()) ?? (course.toLowerCase().startsWith('tkt')?'TKT':'Custom');
 return {...defaultTrainingProfile,programme:course?programme:'CELTA',focus:programme==='Custom'||programme==='TKT'?course:''};
}
/** The course was changed: the programme follows it, and the module only while it holds nothing the teacher typed. */
export function profileForCourse(profile:TrainingProfile,was:string,course:string):TrainingProfile {
 const {programme,focus}=profileFromClass(null,course);
 return {...profile,programme,focus:!profile.focus||profile.focus===profileFromClass(null,was).focus?focus:profile.focus};
}
/** The profile was changed: another programme names the course too, unless the teacher typed a name of their own. */
export const courseForProfile=(course:string,was:TrainingProfile,now:TrainingProfile)=>
 now.programme===was.programme||now.programme==='Custom'||(course&&!TRAINING_PROGRAMMES.includes(course))?course:now.programme;
export function TrainingProfileFields({value,onChange}:{value:TrainingProfile;onChange:(v:TrainingProfile)=>void}) {
 return <div className="ai-profile-grid"><label className="field">Training programme<NSelect value={value.programme} onChange={e=>onChange({...value,programme:e.target.value})}>{TRAINING_PROGRAMMES.map(x=><option key={x}>{x}</option>)}</NSelect></label><label className="field">Training stage<NSelect value={value.stage} onChange={e=>onChange({...value,stage:e.target.value})}>{['Pre-service','In-service','Mixed'].map(x=><option key={x}>{x}</option>)}</NSelect></label><label className="field">Teaching experience<NSelect value={value.experience} onChange={e=>onChange({...value,experience:e.target.value})}>{['New to teaching','Under two years','Two to five years','Over five years','Mixed experience'].map(x=><option key={x}>{x}</option>)}</NSelect></label><label className="field">Assessment date (optional)<DateField label="Assessment date (optional)" quick="none" value={value.examDate} onChange={examDate=>onChange({...value,examDate})}/></label><label className="field">Why are the teachers taking this course?<AutoTextarea maxLength={1500} value={value.goals} onChange={e=>onChange({...value,goals:e.target.value})}/></label><label className="field">Teaching context and qualifications<AutoTextarea maxLength={1500} value={value.context} onChange={e=>onChange({...value,context:e.target.value})}/></label><label className="field">Module, specialism or assessment focus<AutoTextarea maxLength={1500} value={value.focus} onChange={e=>onChange({...value,focus:e.target.value})} placeholder="For example: TKT Module 2, Delta paper practice, or a teaching-practice focus"/></label></div>;
}
