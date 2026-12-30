// Explicit fixture-only voice transport: no microphone, network or provider calls.
/** What the service would do, a step at a time, for a journey to play: `?fakeRtc=hand` puts it on window.__talk. */
function byHand(ch:{emit(e:unknown):void},peer:()=>{connectionState:string;onconnectionstatechange:(()=>void)|null}) {
  let n=0,mine='',timer=0,talking=false;
  const over=()=>{talking=false;ch.emit({type:'output_audio_buffer.stopped'});ch.emit({type:'response.done',response:{status:'completed'}});};
  return {
    sent:[] as Record<string,unknown>[],
    /** The partner answers. The words come ahead of the voice, which takes `ms`. */
    say(text:string,ms=600){ch.emit({type:'response.created'});ch.emit({type:'output_audio_buffer.started'});talking=true;for(const w of text.split(/(?<= )/))ch.emit({type:'response.output_audio_transcript.delta',delta:w});ch.emit({type:'response.output_audio_transcript.done',transcript:text});clearTimeout(timer);timer=window.setTimeout(over,ms);},
    /** The learner starts to talk. When the partner was talking the service stops too, a little later. */
    begin(){mine='you-'+ ++n;clearTimeout(timer);ch.emit({type:'input_audio_buffer.speech_started',item_id:mine});if(talking){talking=false;window.setTimeout(()=>{ch.emit({type:'output_audio_buffer.cleared'});ch.emit({type:'response.done',response:{status:'cancelled'}});},400);}},
    end(text:string){ch.emit({type:'input_audio_buffer.speech_stopped',item_id:mine});ch.emit({type:'conversation.item.input_audio_transcription.completed',item_id:mine,transcript:text});},
    line(state:string){peer().connectionState=state;peer().onconnectionstatechange?.();},
  };
}
export function installFakeRtc() {
  const hand=new URLSearchParams(location.search).get('fakeRtc')==='hand';
  const track={enabled:true,stop(){this.enabled=false;}};
  const fakeStream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>fakeStream}});
  class Channel {
    ended=false;hand:ReturnType<typeof byHand>|null=null;
    readyState='open';onopen:(()=>void)|null=null;onmessage:((e:{data:string})=>void)|null=null;
    emit(event:unknown){this.onmessage?.({data:JSON.stringify(event)});}
    send(raw:string){const e=JSON.parse(raw);if(e.type==='conversation.item.create'&&/time has ended/.test(e.item?.content?.[0]?.text??''))this.ended=true;if(this.hand){this.hand.sent.push(e);if(e.type==='response.create')setTimeout(()=>this.hand!.say(this.ended?'Lovely talking to you. See you on Saturday!':'Hi! It’s a lovely afternoon. What would you like to do?',700),60);return;}if(e.type==='response.create'){
      const closing=this.ended;
      this.emit({type:'response.created'});
      if(!closing){this.emit({type:'input_audio_buffer.speech_started'});this.emit({type:'conversation.item.input_audio_transcription.completed',transcript:'I would choose the park because it is quieter.'});this.emit({type:'input_audio_buffer.speech_stopped'});}
      this.emit({type:'response.output_audio_transcript.done',transcript:closing?'That sounds good. See you then!':'That sounds like a good reason. Shall we meet there?'});
      setTimeout(()=>this.emit({type:'output_audio_buffer.stopped'}),100);
    }}
    close(){this.readyState='closed';}
  }
  class Peer {
    connectionState='connected';ontrack=null;onconnectionstatechange:(()=>void)|null=null;channel=new Channel();
    constructor(){if(hand)(window as unknown as {__talk:unknown}).__talk=this.channel.hand=byHand(this.channel,()=>this);}
   
    createDataChannel(){return this.channel;}addTrack(){}addTransceiver(){}getSenders(){return [];}async createOffer(){return {type:'offer',sdp:'v=0\r\nfixture'};}async setLocalDescription(){}async setRemoteDescription(){setTimeout(()=>this.channel.onopen?.(),100);}close(){this.connectionState='closed';}
  }
  Object.defineProperty(window,'RTCPeerConnection',{configurable:true,value:Peer});
}
