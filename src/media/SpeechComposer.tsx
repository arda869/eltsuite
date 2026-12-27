import { keyLabel } from '../lib/keys';
import { Window, WinMinimiseIcon } from '../components/Window';
import { teacherPanel } from '../ai/teacherPanel';
import { NSelect } from '../components/Select';
import { AiButton } from '../components/AiMark';
import { useAiActivity } from '../components/AiActivity';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AiActions, AiExamples } from '../ai/kit';
import { AiLive, AiLiveLine } from '../ai/live/AiLive';
import { useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { createSpeech, draftDialogue, recordingVoiceOptions, type SpeechTake, type SpeechVoiceOptions } from '../lib/speech';
import { hasVoicePreview, loadVoicePreview } from '../lib/voicePreviews';
import { bufferOf } from '../lib/sound';
import { newId } from '../lib/tasks';
import './speech.css';
import { AddWhere, useAddWhere, type Where } from './AddWhere';
import { performanceText, spokenText } from '../lib/performanceText';
import { DEFAULT_WAY, type Way } from '../lib/listeningWays';
import { WayChoice } from './WayChoice';
import { NOISE_GAIN, roomSound, turnPlan, type Begins } from '../../functions/speech/ways.js';
import type { SpeechInsertion } from '../lib/speechTimeline';
import { DialogueAudience, type DialogueContext } from './DialogueAudience';

type Speaker = { id: string; name: string; voice: string; accent: string };
type Utterance = { id: string; speaker: string; text: string; direction: string; /** None: as long as this way of speaking has it. */ gap?: number; /** How a Fast and messy draft says it starts. */ begins?: Begins; take?: SpeechTake; signature?: string };
const signature = (line: Utterance, speaker: Speaker, way: Way) => JSON.stringify([way, line.text, line.direction, speaker.voice, speaker.accent]);
const presets = ['Natural', 'Loud', 'Whisper', 'Hesitant', 'Excited', 'Self-correction'];
const directions: Record<string, string> = { Natural: '', Loud: 'Speak loudly, projecting to someone across the room, without clipping.', Whisper: 'Whisper confidentially but intelligibly.', Hesitant: 'Sound unsure; preserve the scripted fillers and pauses.', Excited: 'Sound animated and excited, with natural changes of pitch.', 'Self-correction': 'Cut yourself off at the dash, pause briefly, then naturally repair what you just said.' };
const plain = spokenText;
// What each voice sounds like, so teachers can cast without listening to every one.
const VOICE_ABOUT: Record<string, string> = { marin: 'warm, higher', cedar: 'calm, lower', coral: 'bright, higher', ash: 'clear, lower', sage: 'gentle, higher', verse: 'lively, lower', alloy: 'even, mid', ballad: 'soft, lower', echo: 'steady, lower', shimmer: 'light, higher' };
const ACCENTS = ['', 'British (southern England)', 'American (General American)', 'Australian', 'Irish', 'Scottish', 'Canadian', 'Indian English', 'South African', 'New Zealand', 'Nigerian English', 'Singaporean English'];
const accentLabel = (a: string) => a || 'Natural English';
function SpeechComposerPanel({ open, head, onInsert, onClose }: { open: boolean; head: number; onInsert: (lines: SpeechInsertion[], where: Where, way: Way) => void; onClose: () => void }) {
  const [where, setWhere] = useAddWhere('speech');
  const [way, setWay] = useState<Way>(DEFAULT_WAY);
  const [speakers, setSpeakers] = useState<Speaker[]>([{ id: 'a', name: 'Speaker A', voice: 'marin', accent: '' }, { id: 'b', name: 'Speaker B', voice: 'cedar', accent: '' }]);
  const [lines, setLines] = useState<Utterance[]>([{ id: newId(), speaker: 'a', text: '', direction: '' }]);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [playing, setPlaying] = useState('');
  const [voiceOptions, setVoiceOptions] = useState<SpeechVoiceOptions | null>(null);
  const [voicesLoading, setVoicesLoading] = useState(true), [voiceError, setVoiceError] = useState('');
  const [paste, setPaste] = useState(''), [showPaste, setShowPaste] = useState(false);
  const [aiOpen,setAiOpen] = useState(false), [drafting,setAiBusy] = useState(false);
  const live = useLiveAi(), aiBusy = drafting || live.showing;
  const [brief,setBrief] = useState({situation:'',focus:'',level:'B1',turns:12});
  const [audience,setAudience] = useState<DialogueContext>({courseType:'General English',ageGroup:'Adults'});
  const textAreas=useRef<Record<string,HTMLTextAreaElement|null>>({});
  const cancel = useRef(false), mounted = useRef(true), lock = useRef(false);
  const voiceLoad = useRef(0), voiceRoute = useRef('');
  const ctx = useRef<AudioContext | null>(null), nodes = useRef<AudioBufferSourceNode[]>([]);
  const dragId=useRef<string|null>(null);
  const [dragOver,setDragOver]=useState('');
  const [moveNotice,setMoveNotice]=useState('');
  const moveLine=(id:string,target:string)=>{setLines(rows=>{const next=[...rows],from=next.findIndex(l=>l.id===id),to=next.findIndex(l=>l.id===target);if(from<0||to<0||from===to)return rows;next.splice(to,0,next.splice(from,1)[0]);setMoveNotice(`Moved to line ${to+1}.`);return next;});};
  const stop = () => { nodes.current.forEach(n => { try { n.stop(); } catch { /* ended */ } }); nodes.current = []; setPlaying(''); };
  async function refreshVoiceOptions() {
    if (lock.current) return;
    const request = ++voiceLoad.current;
    setVoicesLoading(true); setVoiceError('');
    try {
      const next = await recordingVoiceOptions();
      if (!mounted.current || request !== voiceLoad.current) return;
      if (voiceRoute.current !== next.model) { stop(); voiceRoute.current = next.model; }
      setVoiceOptions(next);
      setSpeakers(current => current.map((speaker, index) => ({ ...speaker,
        voice: next.voices.some(voice => voice.id === speaker.voice) ? speaker.voice : next.voices[index % next.voices.length].id,
        accent: next.supportsAccent ? speaker.accent : '',
      })));
    } catch (cause) { if (mounted.current && request === voiceLoad.current) setVoiceError((cause as Error).message || 'We couldn’t get the voices just now. Try again.'); }
    finally { if (mounted.current && request === voiceLoad.current) setVoicesLoading(false); }
  }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; cancel.current = true; nodes.current.forEach(n => { try { n.stop(); } catch {} }); void ctx.current?.close(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    void refreshVoiceOptions();
    const refresh = () => { if (!lock.current) void refreshVoiceOptions(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [open]);
  const voices = voiceOptions?.voices || [];
  const voiceUnavailable = voicesLoading || !!voiceError || !voices.length;
  const activity=useAiActivity({inWindow:true,active:aiBusy||!!busy&&!busy.startsWith('preview:'),title:'Speech and dialogue',detail:aiBusy?'Drafting your dialogue…':'Making your recording…',error,enabled:open});
  const change = (id: string, patch: Partial<Utterance>) => setLines(rows => rows.map(l => l.id === id ? { ...l, ...patch } : l));
  const speakerOf = (l: Utterance) => speakers.find(s => s.id === l.speaker)!;
  // Finished audio stays usable if model discovery is unavailable or the selected
  // backend model changes. Only edits to this line or its chosen voice stale a take.
  const ready = (l: Utterance) => !!l.take && l.signature === signature(l, speakerOf(l), way);
  // Fast and messy is listened to before it goes in: nobody can tell from the words how it will sound.
  const [heard, setHeard] = useState('');
  // The pause before each line: the one chosen for it, or this way’s own.
  const planOf = (rows: Utterance[]) => turnPlan(rows.map((l) => ({ who: l.speaker, text: plain(l.text), seconds: l.take && l.take.samples.length / l.take.rate, ...(l.begins ? { begins: l.begins } : {}) })), way).map((t, i) => (rows[i].gap === undefined ? t : { gap: rows[i].gap!, how: 'after' as Begins, fade: 0 }));
  const play = async (rows: Utterance[]) => {
    stop();
    const plan = planOf(rows);
    const c = ctx.current ??= new AudioContext(); await c.resume();
    let at = c.currentTime + 0.05, previousStart = at, latestEnd = at;
    let last: AudioBufferSourceNode | undefined, host: { gain: GainNode; end: number } | undefined;
    rows.forEach((l, i) => {
      if (!l.take) return;
      if (i) at = Math.max(previousStart, at + plan[i].gap);
      previousStart = at;
      const n = c.createBufferSource(); n.buffer = bufferOf(l.take.samples, l.take.rate); n.start(at); nodes.current.push(n);
      // As it will be in the recording: a listener’s noise is quieter, and whoever is cut off drops away.
      const gain = c.createGain(), end = at + n.buffer.duration; n.connect(gain).connect(c.destination);
      if (plan[i].how === 'over') gain.gain.value = NOISE_GAIN;
      else { if (plan[i].fade && host) { host.gain.gain.setValueAtTime(1, at); host.gain.gain.linearRampToValueAtTime(0, host.end); } host = { gain, end }; }
      at = Math.max(at, end); if (at > latestEnd) { latestEnd = at; last = n; }
    });
    if (way === 'messy' && rows === writtenLines) {
      try { const room = c.createBufferSource(); room.buffer = bufferOf(roomSound(24000), 24000); room.loop = true; room.connect(c.destination); room.start(); room.stop(latestEnd); nodes.current.push(room); }
      catch (e) { console.error(e); /* The voices are still heard. */ }
      setHeard(sounds);
    }
    setPlaying(rows.length === 1 ? rows[0].id : 'all');
    const endingNode = last;
    if (endingNode) endingNode.onended = () => { if (nodes.current.includes(endingNode)) stop(); };
  };
  const previewVoice=async(s:Speaker)=>{
    const id='preview:'+s.id;
    if(playing===id){stop();return;}
    if(lock.current||aiBusy||voiceUnavailable)return;
    lock.current=true;setBusy(id);setError('');stop();
    try{
      // Resume on the click gesture so Safari can play after the network request.
      const c=ctx.current??=new AudioContext();await c.resume();
      const take=await loadVoicePreview(s.voice,c,voices.find(voice=>voice.id===s.voice)?.previewURL);
      if(mounted.current)await play([{id,speaker:s.id,text:'',direction:'',gap:0,take}]);
    }catch(e){if(mounted.current)setError((e as Error).message||'We couldn’t play this voice just now. Try again.');}
    finally{lock.current=false;if(mounted.current)setBusy('');}
  };
  const generate = async (only?: string) => {
    if (lock.current || voiceUnavailable || !voiceOptions) return;
    lock.current = true; cancel.current = false; setError(''); stop();
    try {
      for (const l of lines) {
        if ((only && only !== l.id) || (!only && ready(l))) continue;
        if (cancel.current) break;
        if (!l.text.trim()) continue;
        setBusy(l.id);
        const s = speakerOf(l);
        const take = await createSpeech({ text: voiceOptions.supportsDirections ? performanceText(l.text) : plain(l.text), voice: s.voice,
          accent: voiceOptions.supportsAccent ? s.accent : '', direction: voiceOptions.supportsDirections ? l.direction : '', expectedModel: voiceOptions.model, way });
        if (!mounted.current) return;
        // A completed take is kept even when stopping a batch; no paid work is discarded.
        change(l.id, { take, signature: signature(l, s, way) });
      }
    } catch (e) { if (mounted.current) { setError((e as Error).message || 'We couldn’t make that line. Try again. Your other lines are still here.'); if ((e as {code?:string}).code?.endsWith('failed-precondition')) { lock.current = false; void refreshVoiceOptions(); } } }
    finally { lock.current = false; if (mounted.current) setBusy(''); }
  };
  const importScript = () => {
    const rows = paste.split('\n').map(t => t.trim()).filter(Boolean);
    if (!rows.length || rows.length > 40) return setError('Paste from 1 to 40 lines.');
    const nextSpeakers = speakers.map(s => ({ ...s }));
    const parsed = rows.map((text,index) => {
      const match = /^([^:\n]{1,40}):\s*(.+)$/.exec(text);
      let speaker = nextSpeakers[index%nextSpeakers.length];
      if (match) {
        speaker = nextSpeakers.find(s => s.name.toLowerCase() === match[1].trim().toLowerCase())!;
        if (!speaker) { speaker = { id: newId(), name: match[1].trim(), voice: voices[nextSpeakers.length % voices.length]?.id || nextSpeakers[0].voice, accent: nextSpeakers[0].accent }; nextSpeakers.push(speaker); }
      }
      return { id: newId(), speaker: speaker.id, text: match ? match[2] : text, direction: '' };
    });
    const used=new Set(parsed.map(l=>l.speaker));
    const cast=nextSpeakers.filter(s=>used.has(s.id));
    if (cast.length > 8 || parsed.some(l => l.text.length > 1200)) return setError('Use up to 8 speakers, and up to 1,200 characters in a line.');
    setSpeakers(cast); setLines(parsed); setShowPaste(false); setError('');
  };
  const close = () => { if (!busy && !aiBusy) { stop(); onClose(); } };
  const nextLine = (index:number,selection?:{start:number;end:number}) => {
    if(lines.length>=40){setError('Use up to 40 lines in one dialogue.');return;}
    const current=lines[index],at=selection?.start??current.text.length;
    const row:Utterance={id:newId(),speaker:speakers[(speakers.findIndex(s=>s.id===current.speaker)+1)%speakers.length].id,text:current.text.slice(selection?.end??at),direction:''};
    // The line is drawn at once and takes the cursor, so the next letter goes in it.
    flushSync(()=>setLines([...lines.slice(0,index),{...current,text:current.text.slice(0,at)},row,...lines.slice(index+1)]));
    const el=textAreas.current[row.id];el?.focus();el?.setSelectionRange(0,0);
  };
  const makeDialogue = async () => {
    if(lock.current || aiBusy)return;
    setAiBusy(true);setError('');
    try {const {lines:rows}=(await live.run(draftDialogue,{...brief,way,context:audience,speakers:speakers.map(({id,name})=>({id,name}))})).data;
      if(!mounted.current)return;
      setLines(rows.map(l=>({...l,text:(l.direction?'('+l.direction+') ':'')+l.text,direction:'',id:newId()})));setAiOpen(false);
    }catch(e){if(!wasStopped(e))setError((e as Error).message);}finally{if(mounted.current)setAiBusy(false);}
  };
  // Nothing written yet: the three ways to start show under the heading, in place of its buttons.
  const empty = !aiOpen && !live.showing && !showPaste && lines.length === 1 && !lines[0].text.trim();
  const writtenLines = lines.filter(l=>l.text.trim());
  const allReady = writtenLines.length > 0 && writtenLines.every(ready);
  // Why the dialogue can't be listened to yet: beside the buttons, and on the button itself.
  const notYet = !writtenLines.length ? 'Write a line first' : allReady ? '' : 'Make the audio, then you can listen';
  const planNow = planOf(writtenLines), gapsNow = planNow.map((t) => t.gap);
  const sounds = JSON.stringify(writtenLines.map((l, i) => [l.signature, gapsNow[i], l.take?.samples.length])), unheard = way === 'messy' && allReady && heard !== sounds;
  const totalSeconds = writtenLines.reduce((end, l, i) => Math.max(end, end + (i ? gapsNow[i] : 0) + (l.take ? l.take.samples.length / l.take.rate : 0)), 0);
  return <Window title="Make speech" sub="Choose the voices, write or draft the lines, listen, then add them to your recording. Each speaker gets their own track." steady className="speech-dialog" bodyClassName="speech-body speech-panes" hidden={!open||activity.minimised} contained="keys" outsideCloses={false} onClose={close} closeDisabled={!!busy || aiBusy}
    headActions={<button type="button" className="win-btn ai-minimise" onClick={activity.minimise} aria-label="Minimise" title="Minimise: keep it running in the corner while you work"><WinMinimiseIcon/></button>}
    note={<div className="speech-feedback"><span>{writtenLines.length ? `${writtenLines.filter(ready).length} of ${writtenLines.length} ${writtenLines.length === 1 ? 'line' : 'lines'} ready${totalSeconds ? ` · about ${Math.floor(totalSeconds / 60)}:${String(Math.round(totalSeconds % 60)).padStart(2, '0')}` : ''}` : ''}{writtenLines.length > 0 && notYet ? ' · ' : ''}{notYet}{unheard ? ' · Listen to it before you add it' : ''}{notYet || writtenLines.length ? ' · ' : ''}AI voices</span>{error && <p role="alert">{error}</p>}{busy && <AiLiveLine>{busy.startsWith('preview:')?'Getting the voice sample…':`Recording line ${lines.findIndex(l => l.id === busy) + 1} of ${lines.length}… Finished lines stay here.`}</AiLiveLine>}</div>}
    actions={<><AddWhere where={where} onChange={setWhere} head={head} disabled={!!busy || aiBusy} />{busy ? <button type="button" className="btn" onClick={() => { cancel.current = true; setError('We’ll stop after this line.'); }}>{busy.startsWith('preview:')?'Getting the sample…':'Stop after this line'}</button> : <><AiButton type="button" className="btn" disabled={aiBusy || voiceUnavailable || allReady || !writtenLines.length} onClick={() => void generate()}>Make the audio</AiButton><button type="button" className="btn" disabled={aiBusy || !allReady} data-tip={notYet || undefined} aria-description={notYet || undefined} onClick={() => playing ? stop() : void play(writtenLines)}>{playing ? 'Stop playback' : 'Listen to dialogue'}</button><button type="button" className="btn primary" aria-description={unheard ? 'Listen to it before you add it' : undefined} disabled={aiBusy || !allReady || unheard || speakers.some(s => !s.name.trim())} onClick={() => { stop(); onInsert(writtenLines.map((l, i) => ({ speakerId: l.speaker, speaker: speakerOf(l).name.trim(), text: plain(l.text) || l.text, gap: gapsNow[i], take: l.take!, ai: { voice: speakerOf(l).voice, accent: speakerOf(l).accent, direction: l.direction, words: l.text, way, ...(way === 'messy' && l.begins ? { begins: planNow[i].how === 'after' ? 'after' as Begins : l.begins } : {}) } })), where, way); setLines([{ id: newId(), speaker: speakers[0].id, text: '', direction: '' }]); }}>Add to timeline</button></>}</>}>
      <section className="speech-cast" aria-label="Speakers"><div className="speech-section"><h3>Voices</h3><span className="speech-count">{speakers.length} of 8</span></div>
        {voicesLoading && <p className="speech-preview-note" role="status">Getting the voices…</p>}{voiceError && <div><p className="speech-preview-note" role="alert">{voiceError}</p><button type="button" className="btn" disabled={voicesLoading} onClick={()=>void refreshVoiceOptions()}>Try again</button></div>}
        <div className="speech-speakers">{speakers.map((s, i) => <fieldset className={'speech-cast-card cast-'+i%4} key={s.id} disabled={!!busy || aiBusy || voiceUnavailable}><legend className="speech-sr">Speaker {i + 1}</legend><span className="speech-avatar" aria-hidden="true">{(/^speaker\b/i.test(s.name.trim()) || !s.name.trim() ? String.fromCharCode(65+i) : s.name.trim()[0]).toUpperCase()}</span><label>Name<input aria-label={"Speaker "+(i+1)+" name"} value={s.name} maxLength={40} onChange={e => setSpeakers(speakers.map(x => x.id === s.id ? { ...x, name: e.target.value } : x))} /></label><label>Voice<NSelect aria-label={"Speaker "+(i+1)+" voice"} value={s.voice} onChange={e => setSpeakers(speakers.map(x => x.id === s.id ? { ...x, voice: e.target.value } : x))}>{voices.map(voice => <option key={voice.id} value={voice.id}>{voice.label}{VOICE_ABOUT[voice.id] ? ` · ${VOICE_ABOUT[voice.id]}` : ''}</option>)}</NSelect></label>{voiceOptions?.supportsAccent ? <label>Accent<NSelect aria-label={"Speaker "+(i+1)+" accent"} value={s.accent} onChange={e => setSpeakers(speakers.map(x => x.id === s.id ? { ...x, accent: e.target.value } : x))}>{[...new Set([...ACCENTS, s.accent])].map(a => <option key={a} value={a}>{accentLabel(a)}</option>)}</NSelect></label> : <label>Native accent<input aria-label={"Speaker "+(i+1)+" native accent"} readOnly value={voices.find(voice=>voice.id===s.voice)?.nativeAccent || 'Voice’s natural accent'}/></label>}<button type="button" className="btn speech-voice-preview" disabled={!!busy||aiBusy||voiceUnavailable||!hasVoicePreview(s.voice,voices.find(voice=>voice.id===s.voice)?.previewURL)} onClick={()=>void previewVoice(s)} title={hasVoicePreview(s.voice,voices.find(voice=>voice.id===s.voice)?.previewURL)?undefined:"This voice has no sample yet. Make one line to hear it."} aria-label={"Preview voice for "+s.name}>{busy==='preview:'+s.id?'Loading…':playing==='preview:'+s.id?'■ Stop':'▷ Preview'}</button>{speakers.length > 1 && <button type="button" className="btn speech-remove" aria-label={'Remove '+(s.name||'this speaker')} title="Remove speaker" disabled={lines.some(l => l.speaker === s.id && l.text.trim())} onClick={() => { const rest = speakers.filter(x => x.id !== s.id); setSpeakers(rest); setLines(lines.map(l => l.speaker === s.id ? { ...l, speaker: rest[0].id } : l)); }}>×</button>}</fieldset>)}</div>
        <button type="button" className="speech-add-speaker" disabled={!!busy || aiBusy || voiceUnavailable || speakers.length >= 8} onClick={() => setSpeakers([...speakers, { id: newId(), name: `Speaker ${String.fromCharCode(65+speakers.length)}`, voice: voices[speakers.length % voices.length].id, accent: '' }])}>+ Add speaker</button>
        <p className="speech-preview-note">{voiceOptions && !voices.some((voice) => hasVoicePreview(voice.id, voice.previewURL)) ? 'These voices have no samples yet. Make one line to hear a voice.' : 'Samples are free to listen to.'}</p>
      </section>
      <section className="speech-sheet" aria-label="Dialogue"><div className="speech-section"><h3>Script</h3>{!empty && <span className="speech-section-acts"><AiButton type="button" className="btn small-btn" disabled={!!busy || aiBusy} onClick={()=>{setAiOpen(!aiOpen);setShowPaste(false);}}>Draft with AI</AiButton><button type="button" className="btn small-btn" disabled={!!busy || aiBusy} onClick={() => { setShowPaste(!showPaste); setAiOpen(false); }}>Paste a script</button></span>}</div>
        <WayChoice value={way} onChange={setWay} disabled={!!busy||aiBusy}/>
        {(aiOpen || live.showing) && <div className="speech-paste"><div className="speech-ask" hidden={aiBusy}><h4>Describe the dialogue</h4><DialogueAudience onChange={setAudience} onLevel={level=>setBrief(b=>({...b,level}))}/><label>Situation<textarea rows={2} maxLength={2000} value={brief.situation} onChange={e=>setBrief({...brief,situation:e.target.value})} placeholder="Two colleagues rearrange a meeting after a misunderstanding."/></label><label>Language or skill to focus on<input maxLength={1000} value={brief.focus} onChange={e=>setBrief({...brief,focus:e.target.value})} placeholder="e.g. polite requests, clarification, past experiences"/></label><div className="speech-line-top"><label>Learner level<NSelect aria-label="Dialogue level" value={brief.level} onChange={e=>setBrief({...brief,level:e.target.value})}>{['A1','A2','B1','B2','C1','C2'].map(l=><option key={l}>{l}</option>)}</NSelect></label><label>Length<NSelect aria-label="Dialogue length" value={brief.turns} onChange={e=>setBrief({...brief,turns:Number(e.target.value)})}>{[6,12,20].map(n=><option key={n} value={n}>{n} lines</option>)}</NSelect></label></div><AiExamples examples={['Two colleagues rearrange a meeting after a misunderstanding','A customer returns a faulty phone to a shop','Friends decide where to go on Saturday','A learner asks a teacher for an extension']} disabled={aiBusy} onPick={text=>setBrief({...brief,situation:text})}/></div>{aiBusy?<AiLive live={live} {...suiteWork.dialogue} className="is-small"/>:<AiActions note={<>Uses the speakers on the left. The draft replaces the lines you have now, and you can change it before you make the voices.</>}><AiButton type="button" className="btn primary" disabled={!brief.situation.trim()} credits={1} onClick={()=>void makeDialogue()}>Write dialogue</AiButton></AiActions>}</div>}
        {showPaste && <div className="speech-paste"><label>One line each. Start a line with the speaker’s name to give it to them.<textarea autoFocus rows={5} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Alex: I was going to— no, hang on. Friday works.\nSam: Friday? Um… yes, I think so.'} /></label><p className="hint">This replaces the lines you have now.</p><button type="button" className="btn" onClick={importScript}>Use this script</button></div>}
        <p className="speech-hint">Write naturally. <kbd>Enter</kbd> starts the next speaker’s line; <kbd>{keyLabel('Shift+Enter')}</kbd> stays with the same speaker. {voiceOptions?.supportsDirections !== false ? <>Say how in brackets: <b>(hesitates)</b>, <b>(whispers)</b>, <b>(laughs)</b>. The voice follows these words and doesn’t read them aloud.</> : <>These voices read in their own way and accent. Words in brackets are left out.</>}</p>
        {empty && <div className="speech-start" role="group" aria-label="How to start"><AiButton type="button" className="speech-start-card" disabled={!!busy||aiBusy} onClick={()=>setAiOpen(true)}><b>Draft with AI</b><span>Describe the situation and level. You get a script to edit.</span></AiButton><button type="button" className="speech-start-card" disabled={!!busy||aiBusy} onClick={()=>setShowPaste(true)}><b>Paste a script</b><span>One line each, like “Alex: Hello”. Speakers are added for you.</span></button><button type="button" className="speech-start-card" disabled={!!busy||aiBusy} onClick={()=>textAreas.current[lines[0].id]?.focus()}><b>Write it here</b><span>Type the first line below. Enter starts the next speaker.</span></button></div>}
        <p className="speech-sr" role="status">{moveNotice}</p><div className="speech-script" aria-label="Dialogue script">{lines.map((l,i)=><div className={'speech-script-row cast-'+Math.max(0,speakers.findIndex(x=>x.id===l.speaker))%4+(dragOver===l.id?' drop-target':'')} key={l.id} onDragOver={e=>{if(dragId.current&&!busy&&!aiBusy){e.preventDefault();setDragOver(l.id);e.dataTransfer.dropEffect='move';}}} onDrop={e=>{e.preventDefault();if(dragId.current&&!busy&&!aiBusy)moveLine(dragId.current,l.id);dragId.current=null;setDragOver('');}}>
          <button type="button" className="speech-drag" aria-label={"Move line "+(i+1)+". Use Arrow Up or Arrow Down to reorder."} title="Drag to reorder · Arrow keys to move" disabled={!!busy||aiBusy} draggable={!busy&&!aiBusy} onDragStart={e=>{dragId.current=l.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',l.id);}} onDragEnd={()=>{dragId.current=null;setDragOver('');}} onKeyDown={e=>{const to=e.key==='ArrowUp'?i-1:e.key==='ArrowDown'?i+1:-1;if(to>=0&&to<lines.length){e.preventDefault();moveLine(l.id,lines[to].id);}}}><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true">{[4,10,16].flatMap(y=>[3,9].map(x=><circle key={x+':'+y} cx={x} cy={y} r="1.5" fill="currentColor"/>))}</svg></button>
          <div className="speech-script-speaker"><span className="speech-line-number">{String(i+1).padStart(2,'0')}</span><NSelect aria-label={`Line ${i+1} speaker`} disabled={!!busy||aiBusy} value={l.speaker} onChange={e=>change(l.id,{speaker:e.target.value})}>{speakers.map(s=><option key={s.id} value={s.id}>{s.name||'Unnamed speaker'}</option>)}</NSelect></div>
          <textarea aria-label={`Dialogue line ${i+1}`} disabled={!!busy||aiBusy} ref={el=>{textAreas.current[l.id]=el;if(el){el.style.height='auto';el.style.height=el.scrollHeight+'px';}}} rows={1} maxLength={1200} value={l.text} placeholder={i===0?(voiceOptions?.supportsDirections===false?'I thought it was Thursday… sorry, Friday.':'(hesitates) I thought it was Thursday— sorry, Friday.'):'Write the next reply…'} onChange={e=>change(l.id,{text:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();nextLine(i,{start:e.currentTarget.selectionStart,end:e.currentTarget.selectionEnd});}if(e.key==='Backspace'&&!l.text&&i>0){e.preventDefault();setLines(lines.filter(x=>x.id!==l.id));requestAnimationFrame(()=>textAreas.current[lines[i-1].id]?.focus());}}}/>
          <div className="speech-row-actions"><button type="button" className="btn" aria-label={"Listen to line "+(i+1)} title={ready(l)?'Listen':'Make the voice first'} disabled={!!busy||aiBusy||!ready(l)} onClick={()=>playing===l.id?stop():void play([l])}>{playing===l.id?'■':'▷'}</button><AiButton type="button" className="btn" aria-label={l.take?`Make line ${i+1} again`:`Make the voice for line ${i+1}`} title={l.take?'Make it again':'Make the voice'} working={busy===l.id} disabled={!!busy||aiBusy||voiceUnavailable||!l.text.trim()} onClick={()=>void generate(l.id)} /></div>
          <details className="speech-line-settings"><summary aria-label={`Options for line ${i+1}`}>•••{ready(l)&&<span aria-label="Ready"> ✓</span>}</summary><div>
            <label>Delivery<NSelect aria-label={`Line ${i+1} delivery`} disabled={!!busy||aiBusy||!voiceOptions?.supportsDirections} value={presets.find(k=>directions[k]===l.direction)??'Custom'} onChange={e=>change(l.id,{direction:directions[e.target.value]??l.direction})}>{presets.map(k=><option key={k}>{k}</option>)}<option>Custom</option></NSelect></label>
            <label>How to say it<input disabled={!!busy||aiBusy||!voiceOptions?.supportsDirections} value={l.direction} maxLength={600} onChange={e=>change(l.id,{direction:e.target.value})}/></label>
            <label>Before this line<NSelect aria-label={`Pause before line ${i+1}`} value={l.gap??''} disabled={i===0||!!busy||aiBusy} onChange={e=>change(l.id,{gap:e.target.value===''?undefined:Number(e.target.value)})}><option value="">As they speak</option><option value={-.4}>Interrupt · overlap 0.4 s</option><option value={0}>No gap</option><option value={.25}>Short pause · 0.25 s</option><option value={.6}>Thinking pause · 0.6 s</option><option value={1.2}>Long pause · 1.2 s</option></NSelect></label>
            <div className="speech-line-buttons"><AiButton type="button" className="btn" disabled={!!busy||aiBusy||voiceUnavailable||!l.text.trim()} onClick={()=>void generate(l.id)}>{l.take?'Make it again':'Make the voice'}</AiButton><button type="button" className="btn" disabled={!!busy||aiBusy||!ready(l)} onClick={()=>playing===l.id?stop():void play([l])}>{playing===l.id?'Stop':'Listen'}</button><button type="button" className="btn" disabled={!!busy||aiBusy||i===0} onClick={()=>{const next=[...lines];[next[i-1],next[i]]=[next[i],next[i-1]];setLines(next);}}>Move up</button><button type="button" className="btn" disabled={!!busy||aiBusy||lines.length===1} onClick={()=>setLines(lines.filter(x=>x.id!==l.id))}>Remove line</button></div>
            {l.take?.transcript&&<p className="speech-transcript"><b>What was spoken:</b> {l.take.transcript}</p>}
          </div></details>
        </div>)}</div>
        <button type="button" className="btn" disabled={!!busy || aiBusy || lines.length >= 40} onClick={() => setLines([...lines, { id: newId(), speaker: speakers[(lines.length) % speakers.length].id, text: '', direction: '' }])}>+ Add line</button>
      </section>
  </Window>;
}

export const SpeechComposer = teacherPanel(SpeechComposerPanel);
