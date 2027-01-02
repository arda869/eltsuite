import { saidOr } from '../lib/saidOr';
import { tapWords } from '../lib/tapWords';
import {createContext,lazy,Suspense,useContext,useState,type KeyboardEvent} from 'react';
import type {JSONContent} from '@tiptap/react';
import {ActivityStage,TimerNode} from './ActivityStage';
import {GameBox,GameBoxOpening,StartIcon,useOpening} from './GameBox';
import {ACTIVITY_LABELS,configFromNode,validateActivity,VERSIONED_KINDS,type ActivityItem} from './model';
import {useActivityHalf,useTaskInteraction} from './wayContext';
import {wayOfSettings} from './way';
import {configForLearner,initialActivity,stateForLearner,transition,withRoll,type ActivityAction} from './state';
import { IN_FILE } from '../offline/inFile';
export const LocalActivityMode=createContext(false);
/** A task at rest in the lesson editor: an activity that is edited on its own look shows that look, not the try-out. */
export const EditorRestMode=createContext(false);
const ActivityAtRest=lazy(()=>import('./ActivityTyping'));
const BoardAtRest=lazy(()=>import('./BoardTyping').then(m=>({default:m.BoardAtRest})));
// Kept in step with TYPED_KINDS in activityParts.ts by test/communicative-way.test.mjs; named here so learners' pages don't load the editor.
export const REST_LOOK_KINDS=['bingo','taboo','dominoes','memory','findSomeone','survey','cue','strips','ranking','goFish','ships','secretPicture','opinion','speaking','backToBoard','sealedBids','findPartner','snap','counters','tiles','passWrite','formFill','spot','compareAccounts','guessChart','languageMaze','logicGrid','pairedCrossword','hangman','caseConference'];
/** One learner's part of an activity, without the teacher's controls: 0 is learner A. */
export const LocalLearnerPreviewMode=createContext<number|null>(null);
type LocalActivityProps={node:JSONContent;classId?:string;renderItem?:(item:ActivityItem)=>React.ReactNode};
export function LocalActivity(props:LocalActivityProps){
 // In the lesson editor, an activity made as two halves shows the half chosen in the task's version switcher.
 const half=useActivityHalf(),rest=useContext(EditorRestMode),given=useContext(LocalLearnerPreviewMode);
 // A lesson somebody shared with a learner: who has which card is their teacher's to give out, in class.
 if(props.node.attrs?.sealed)return <p className="hint" role="note">{given!==null?'You do this activity in class with your teacher.':'This activity is not available in this live lesson. Your teacher can use it from a Class lesson.'}</p>;
 // Only a downloaded lesson is played by everyone on one device. Anywhere else a teacher looks at the activity here, and
 // plays it on the devices of “As a learner” (src/devices).
 if(!rest&&!IN_FILE&&given===null)return <EditorRestMode.Provider value={true}><LocalActivity {...props}/></EditorRestMode.Provider>;
 if(rest&&REST_LOOK_KINDS.includes(props.node.attrs?.kind))return <Suspense fallback={null}><ActivityAtRest c={configFromNode(props.node)} half={half&&VERSIONED_KINDS.includes(props.node.attrs?.kind)?half:undefined} classId={props.classId??''}/></Suspense>;
 if(rest&&props.node.attrs?.kind==='board')return <Suspense fallback={null}><BoardAtRest c={configFromNode(props.node)} classId={props.classId??''}/></Suspense>;
 const seat=half&&VERSIONED_KINDS.includes(props.node.attrs?.kind)?(half==='B'?1:0):null;
 return seat===null?<PlayableLocalActivity {...props}/>:<LocalLearnerPreviewMode.Provider value={seat}><div className="ca-half" data-half={half}><PlayableLocalActivity key={half} {...props}/></div></LocalLearnerPreviewMode.Provider>;
}
/** A timer runs where it is. In the lesson editor it has the size it has while it is edited. */
export function LocalTimer({node,classId='',teacher}:{node:JSONContent;classId?:string;teacher:boolean}){
 const rest=useContext(EditorRestMode),way=useTaskInteraction();
 return rest?<Suspense fallback={null}><ActivityAtRest c={configFromNode(node,way)} classId={classId}/></Suspense>:<TimerNode node={node} teacher={teacher} classId={classId}/>;
}
function PlayableLocalActivity({node,renderItem,classId=''}:LocalActivityProps) {
 const config=configFromNode(node),learnerSeat=useContext(LocalLearnerPreviewMode),rest=useContext(EditorRestMode);
 // Go fish, Battleships and Secret picture on your own are played with the computer: one learner, straight into the game.
 const alone=['goFish','ships','secretPicture'].includes(config.kind)&&learnerSeat===null&&wayOfSettings(config.kind,config.settings)==='own';
 const initialNames=Array.from({length:alone?1:Math.max(2,(learnerSeat??0)+1)},(_,i)=>`Learner ${String.fromCharCode(65+i)}`).join('\n');
 const [names,setNames]=useState(initialNames),[role,setRole]=useState(alone?'offline-0':learnerSeat===null?'teacher':`offline-${learnerSeat}`),[covered,setCovered]=useState(false),[error,setError]=useState('');
 const [state,setState]=useState(()=>{const ready=initialActivity(config,initialNames.split('\n').map((name,i)=>({id:`offline-${i}`,name})));if(learnerSeat===null&&!alone)return ready;try{return transition(config,ready,{type:'start'},{id:'teacher',teacher:true},Date.now());}catch{return ready;}});
 const send=(command:ActivityAction)=>{try{const action=command.type==='roll'?withRoll(config,command,n=>Math.floor(Math.random()*n)):command.type==='call'&&!command.itemId?{...command,itemId:config.items.find(i=>!state.called.includes(i.id))?.id??''}:command;setState(transition(config,state,action,{id:role,teacher:role==='teacher'},Date.now()));setError('');}catch(e){setError(saidOr(e));}};
 const teacher=role==='teacher';
 // In a downloaded lesson an activity stands in its box until the teacher starts it, as it does live.
 const inBox=IN_FILE&&learnerSeat===null&&!alone,opening=useOpening(inBox?state.phase==='ready':null);
 const setPlayers=(next:string)=>{setNames(next);setState(initialActivity(config,next.split('\n').map(x=>x.trim()).filter(Boolean).map((name,n)=>({id:'offline-'+n,name}))));};
 // One learner's card of an activity that isn't finished yet: what is still to do, never the learner's waiting screen.
 if(rest&&!teacher&&state.phase==='ready')return <p className="hint">{ACTIVITY_LABELS[config.kind]}: {validateActivity(config)[0]?.message??tapWords('Click to edit.')}</p>;
 if(inBox&&state.phase==='ready')return <div className="ca-local"><Players names={names} onChange={setPlayers}/><div className="ca ca-start"><GameBox config={config} note="Everyone plays on this device."><button type="button" className="btn primary" onClick={()=>send({type:'start'})}><StartIcon/>Start the activity</button>{error&&<p role="alert" className="gb-why">{error}</p>}</GameBox></div></div>;
 // In the lesson editor the task is only looked at: no players and no choice of screen above it.
 return <div className="ca-local">{IN_FILE&&learnerSeat===null&&<><p className="hint">This file has everyone’s cards on one device. To show a learner their card, choose their name, then pass the device to them.</p>{state.phase==='ready'&&<Players names={names} onChange={setPlayers}/>}<div className="ca-view-as-row"><span>View</span><span className="ca-view-as" role="radiogroup" aria-label="Choose a screen to show">{[{id:'teacher',name:'Teacher view'},...state.people.map(p=>({id:p.id,name:p.name}))].map(v=><button key={v.id} type="button" role="radio" aria-checked={role===v.id} className={role===v.id?'on':''} onClick={()=>{setRole(v.id);setCovered(v.id!=='teacher');}}>{v.id==='teacher'?v.name:`As ${v.name}`}</button>)}</span></div></>}{covered?<div className="ca-wait"><b>Pass the device to {state.people.find(p=>p.id===role)?.name}</b><button type="button" className="btn primary" onClick={()=>setCovered(false)}>Open my activity</button></div>:<div className={'gb-host'+(opening?' gb-is-opening':'')}>{opening&&<GameBoxOpening config={config}/>}<ActivityStage classId={classId} config={teacher?config:configForLearner(config,state,role)} state={teacher?state:stateForLearner(config,state,role)} selfId={role} teacher={teacher} send={send} error={error} renderItem={renderItem} progressHere/></div>}</div>;
}

const PLAYER_COLOURS=6;
// Players as name tags: type a name and press Enter. Each one gets a colour, the same as their token.
function Players({names,onChange}:{names:string;onChange:(next:string)=>void}){
 const list=names.split('\n').map(x=>x.trim()).filter(Boolean),[draft,setDraft]=useState('');
 const add=()=>{const name=draft.trim();if(!name||list.length>=30)return;onChange([...list,name].join('\n'));setDraft('');};
 const key=(e:KeyboardEvent<HTMLInputElement>)=>{if(e.key==='Enter'||e.key===','){e.preventDefault();add();}else if(e.key==='Backspace'&&!draft&&list.length)onChange(list.slice(0,-1).join('\n'));};
 return <div className="ca-players-edit"><span className="ca-players-label">Players</span><div className="ca-player-tags">{list.map((name,n)=><span key={n} className="ca-player-tag" style={{['--c' as string]:`var(--team-${n%PLAYER_COLOURS+1})`}}><span className="avatar c" aria-hidden="true">{name.split(/\s+/).map(w=>w[0]).slice(0,2).join('')}</span>{name}<button type="button" aria-label={`Remove ${name}`} onClick={()=>onChange(list.filter((_,i)=>i!==n).join('\n'))}>×</button></span>)}<input value={draft} placeholder={list.length?'Add a player…':'Type a name and press Enter'} aria-label="Add a player" onChange={e=>setDraft(e.target.value)} onKeyDown={key} onBlur={add}/></div></div>;
}
