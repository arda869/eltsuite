import test from 'node:test';
import assert from 'node:assert/strict';
import {PRICE_REVIEW_AFTER,RESERVATION_PER_CALL} from '../../functions/ai/budget.js';
import {mediaRequests,mediaReservation,wav,sameWords} from '../../functions/ai/media-contract.js';
const image={kind:'image',title:'A garden',prompt:'An original garden',alt:'A garden',lines:[]};
test('media plans reject missing resources, excessive assets and unsafe spending',()=>{
 assert.equal(mediaRequests({tasks:[{mediaPlan:[image]}]})[0].id,'t0_m0');
 assert.throws(()=>mediaRequests({tasks:[{mediaPlan:[{...image,prompt:''}]}]}));
 assert.throws(()=>mediaRequests({tasks:Array.from({length:5},()=>({mediaPlan:[image]}))}));
 assert.throws(()=>mediaReservation(image,20000000));assert.throws(()=>mediaReservation(image,0,PRICE_REVIEW_AFTER));
 assert.equal(mediaReservation({...image,source:'commons'},0,Date.parse('2026-11-01')).amount,3*RESERVATION_PER_CALL);
});
test('saved audio is a complete PCM WAV and script mismatches fail comparison',()=>{
 const b=wav(Buffer.alloc(48000));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(40),48000);assert.equal(b.readUInt32LE(24),24000);
 assert.equal(sameWords('We’re ready.','We\'re ready!'),true);assert.equal(sameWords('We must go.','We should go.'),false);assert.equal(sameWords('Hello.','Hello. Thank you.'),false);
});
test('selected Google image models reserve enough for output before the teacher allowance is spent',()=>{
 const now=Date.parse('2026-12-06');
 assert.equal(mediaReservation(image,0,now).amount,100000);
 for(const model of ['gemini-3.1-flash-image','gemini-3-pro-image']) {
  assert.equal(mediaReservation({...image,model},0,now).amount,1000000);
  assert.equal(mediaReservation({...image,model,source:'editorial'},0,now).amount,2*(1000000+RESERVATION_PER_CALL));
  assert.equal(mediaReservation({...image,model,source:'commons'},0,now).amount,3*RESERVATION_PER_CALL);
  assert.throws(()=>mediaReservation({...image,model},19500000,now));
  assert.equal(mediaReservation({...image,model},19500000,now,true).balance,20500000);
 }
 assert.equal(mediaReservation(image,19500000,now).balance,19600000);
});
test('new lesson voice models reserve their larger allowance while the default stays unchanged',()=>{
 const asset={kind:'audio',lines:[{},{}]},now=Date.parse('2026-12-06');
 assert.equal(mediaReservation(asset,0,now).amount,120000);
 for(const model of ['gpt-realtime-2.1','gpt-audio-1.5','eleven_v4','eleven_v3','eleven_multilingual_v2','eleven_flash_v2_5','eleven_flash_v2']) {
  assert.equal(mediaReservation({...asset,model},0,now).amount,1000000);
  assert.throws(()=>mediaReservation({...asset,model},19500000,now));
  assert.equal(mediaReservation({...asset,model},19500000,now,true).balance,20500000);
 }
});
