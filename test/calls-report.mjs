// When a call journey fails: what each page and the stand-in server knew at that moment, so one run is enough to see why.
// No sound or picture is kept, only counts.
const inPage = async () => {
  if (!window.__pcs) return { page: location.pathname, note: 'no calls here' };
  const { engineState } = await import('/src/lib/callEngine.ts'), s = engineState();
  const pcs = await Promise.all(window.__pcs.map(async (pc, i) => {
    if (pc.connectionState === 'closed') return `${i} closed`;
    const all = [...(await pc.getStats().catch(() => new Map())).values()], pair = all.find((x) => x.type === 'candidate-pair' && x.nominated);
    return { i, connection: pc.connectionState, ice: pc.iceConnectionState, gathering: pc.iceGatheringState, signaling: pc.signalingState, got: pair?.bytesReceived, gave: pair?.bytesSent,
      received: all.filter((x) => x.type === 'inbound-rtp').map((x) => ({ line: x.mid, kind: x.kind, packets: x.packetsReceived, lost: x.packetsLost, frames: x.framesDecoded, height: x.frameHeight, level: x.audioLevel })),
      sent: all.filter((x) => x.type === 'outbound-rtp').map((x) => ({ line: x.mid, kind: x.kind, rid: x.rid, packets: x.packetsSent, frames: x.framesEncoded })),
      lines: pc.getTransceivers().map((t) => [t.mid, t.receiver.track.kind, t.currentDirection, t.sender.track ? `${t.sender.track.readyState}${t.sender.track.enabled ? '' : ' off'}${t.sender.track.muted ? ' muted' : ''}` : '-'].join(' ')) };
  }));
  return { page: location.pathname, call: { status: s.status, error: s.error, lost: !!s.lost, mic: s.mic, cam: s.cam, url: s.call?.url }, tiles: s.tiles.map((t) => ({ name: t.name, local: t.local, audio: t.audio, soundTrack: t.audioTrack ? t.audioTrack.readyState + (t.audioTrack.muted ? ' muted' : '') : 'none', video: t.video, pictureTrack: t.videoTrack ? true : t.video && !t.local && ![...document.querySelectorAll('[data-person]')].some((e) => e.dataset.person === t.key && e.checkVisibility()) ? 'not on this screen' : false, network: t.network })), players: [...document.querySelectorAll('audio')].map((a) => ({ paused: a.paused, track: a.srcObject?.getAudioTracks?.()[0]?.id?.slice(0, 8), at: a.currentTime })), connections: pcs };
};
export async function report(name, pages, { asked, notes } = {}) {
  console.log(`---- report: ${name}`);
  for (const [i, p] of pages.entries()) {
    const r = await Promise.race([p.evaluate(inPage), new Promise((yes) => setTimeout(yes, 8000, { note: 'the page doesn’t answer' }))]).catch((e) => ({ note: String(e.message).slice(0, 200) }));
    console.log(`page ${i}`, JSON.stringify(r));
  }
  const live = await pages[0]?.evaluate(() => JSON.parse(localStorage.mockrtdb || '{}').ownCalls ?? {}).catch(() => ({}));
  for (const [id, c] of Object.entries(live ?? {})) console.log(`server ${id}`, JSON.stringify({ who: Object.fromEntries(Object.entries(c.who ?? {}).map(([k, w]) => [k, w.name])), here: c.here, on: c.on, off: c.off, sfu: c.sfu, moved: c.moved }));
  if (notes?.length) console.log('notes', notes.join(' | '));
  if (asked) console.log('asked of the SFU, the last 60', JSON.stringify(asked.slice(-60).map((a) => [a.method, a.path, a.session?.slice(0, 4), a.status, a.error, (a.tracks ?? []).map((t) => t.trackName ?? t.mid).join(','), a.at && `${Math.round((a.at - asked[0].at) / 100) / 10}s +${a.ms}ms`])));
  console.log('---- end of report');
}
/** `--only=words` (or ONLY=words) runs the parts whose name has those words, `a|b` either; `--list` prints the names. */
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? process.env.ONLY ?? '';
export const listing = process.argv.includes('--list');
export const chosen = (name) => (listing ? (console.log(name), false) : !only || only.split('|').some((x) => name.includes(x)));
