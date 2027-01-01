import { useState, type ReactNode } from 'react';
import { host, isOwn, isOwnClass, otherCamera, setNoise, useDevice, type EngineState, type Tile } from '../lib/callEngine';
import { callLinkUrl, type OpenCall } from '../lib/calls';
import { backgroundName } from '../lib/backgrounds';
import { copyText } from '../lib/copyText';
import { Avatar } from './avatars';
import { Backgrounds } from './Backgrounds';
import { hostRows, I, moveClass, NotHere, PersonSwitch } from './CallScreen';
import { Chevron } from './Chevron';
import { DoorList } from './DoorList';
import { PhoneSheet, SheetRow } from './phone';
import { ShareOut } from './ShareOut';
import { canMake, partOf, type CallTeaching } from '../lib/callLesson';
import { changePart, partNote } from '../callLesson/CallLesson';
import './call-phone.css';

// What a call opens on a phone: More, and the people in it. `dark` over the call itself, which is always dark.

const look = (dark?: boolean) => 'ks-sheet' + (dark ? ' is-dark' : '');
const next = <Chevron side size={16} />;

/** A row a screen adds to More: everyone in the lesson, leaving the video. */
export type MoreRow = { icon: string; label: string; on?: boolean; go: () => void };

export function MoreSheet({ s, call, close, dark, rows = [] }: { s: EngineState; call: OpenCall; close: () => void; dark?: boolean; rows?: MoreRow[] }) {
  const [part, setPart] = useState<'mic' | 'cam' | 'back' | null>(null);
  const back = () => setPart(null), mics = s.devices.filter((d) => d.kind === 'audioinput'), cams = s.devices.filter((d) => d.kind === 'videoinput');
  const other = s.cam ? otherCamera() : undefined;
  if (part === 'back') return <PhoneSheet key="back" title="Background" onClose={close} back={back} className={look(dark) + ' ks-back-sheet'} clear><div role="menu" aria-label="Background"><Backgrounds s={s} call={call} close={close} /></div></PhoneSheet>;
  if (part) {
    const mic = part === 'mic', now = (mic ? s.mics : s.cams) ?? (mic ? mics : cams)[0]?.id;
    return (
      <PhoneSheet key={part} title={mic ? 'Microphone' : 'Camera'} onClose={close} back={back} className={look(dark)}>
        <div role="radiogroup" aria-label={mic ? 'Microphone' : 'Camera'}>
          {(mic ? mics : cams).map((d) => <button key={d.id} type="button" role="radio" aria-checked={now === d.id} className="pho-row" onClick={() => (void useDevice(mic ? 'audioinput' : 'videoinput', d.id), close())}><span>{d.label}</span>{now === d.id && <I n="check" s={20} />}</button>)}
        </div>
      </PhoneSheet>
    );
  }
  const named = (list: typeof mics, id?: string) => (list.find((d) => d.id === id) ?? list[0])?.label;
  return (
    <PhoneSheet key="more" title="More" onClose={close} className={look(dark)}>
      {rows.map((r) => <SheetRow key={r.label} icon={<I n={r.icon} s={22} />} label={r.label} checked={r.on} onClick={() => (close(), r.go())} />)}
      {other && <SheetRow icon={<I n="turn" s={22} />} label="Turn the camera round" onClick={() => (void useDevice('videoinput', other), close())} />}
      {mics.length > 0 && <SheetRow icon={<I n="mic" s={22} />} label="Microphone" hint={named(mics, s.mics)} end={next} onClick={() => setPart('mic')} />}
      {cams.length > 0 && <SheetRow icon={<I n="cam" s={22} />} label="Camera" hint={named(cams, s.cams)} end={next} onClick={() => setPart('cam')} />}
      {!isOwn(call.url) && <SheetRow icon={<I n="blur" s={22} />} label="Background" hint={backgroundName(s.bg)} end={next} onClick={() => setPart('back')} />}
      <SheetRow icon={<I n="noise" s={22} />} label="Reduce background noise" checked={!!s.noise} onClick={() => void setNoise(!s.noise)} />
      {isOwnClass(call.url) && !call.group && s.tiles.some((t) => t.local && t.owner) && <SheetRow icon={<I n="people" s={22} />} label="Move the class to its other room" hint="If the call isn’t working well" onClick={() => (close(), void moveClass())} />}
      {call.code && <>
        <SheetRow icon={<I n="link" s={22} />} label="Copy the call’s link" onClick={() => (void copyText(callLinkUrl(call.code!)), close())} />
        <ShareOut link={callLinkUrl(call.code)} title={call.title} className="pho-row" />
      </>}
    </PhoneSheet>
  );
}

const face = (t: Tile, size: number): ReactNode => (t.photo && !t.avatar ? <img src={t.photo} alt="" referrerPolicy="no-referrer" width={size} height={size} /> : <Avatar k={t.avatar} name={t.name} size={size} />);
/** The people in the call. A teacher presses one to turn off their microphone or camera, to ask for it, or to remove them. */
export function PeopleSheet({ s, teacher, call, onClose, t: part }: { t: CallTeaching; s: EngineState; teacher: boolean; call: OpenCall; onClose: () => void }) {
  const [one, setOne] = useState('');
  const t = s.tiles.find((x) => x.id === one);
  const list = [...s.tiles].sort((a, b) => (s.hands[b.id] ? 1 : 0) - (s.hands[a.id] ? 1 : 0) || Number(b.local) - Number(a.local));
  if (t) return (
    <PhoneSheet key={t.id} title={t.name} onClose={() => setOne('')} className={look(true)}>
      {canMake(part, t) && <SheetRow icon={<I n="teach" s={22} />} label={part.teachers[t.key!] ? 'Make a learner' : 'Make a teacher'} onClick={() => { void changePart(call, part, t); setOne(''); }} />}
      {hostRows(t).map((r) => <SheetRow key={r.label} icon={<I n={r.icon} s={22} />} label={r.label} danger={r.danger} onClick={() => { r.go(); setOne(''); }} />)}
    </PhoneSheet>
  );
  return (
    <PhoneSheet key="people" title="People in the call" sub={`${s.tiles.length} ${s.tiles.length === 1 ? 'person' : 'people'}`} onClose={onClose} className={look(true) + ' ks-people-sheet'}>
      {teacher && call.classId && !call.group && <DoorList classId={call.classId} dark />}
      {list.map((t) => {
        const who = <>
          <span className="ks-p-face">{face(t, 36)}</span>
          <span>{t.local ? `${t.name} (you)` : t.name}<small>{partOf(part, t)}{t.network === 'bad' && ' · Weak connection'}{s.hands[t.id] && ' · Hand up'}</small></span>
          <PersonSwitch what="mic" on={t.audio} name={t.name} /><PersonSwitch what="cam" on={t.video} name={t.name} />
        </>;
        return teacher && !t.local ? <button key={t.id} type="button" className="pho-row" onClick={() => setOne(t.id)}>{who}{next}</button> : <div key={t.id} className="pho-row">{who}</div>;
      })}
      {partNote(part, s.tiles) && <p className="ks-partnote">{partNote(part, s.tiles)}</p>}
      {teacher && s.tiles.length > 1 && <>
        <h3>Everyone</h3>
        <SheetRow icon={<I n="micOff" s={22} />} label="Turn off microphones" onClick={() => host('mute')} />
        <SheetRow icon={<I n="camOff" s={22} />} label="Turn off cameras" onClick={() => host('camOff')} />
        <SheetRow icon={<I n="mic" s={22} />} label="Ask to turn on microphones" onClick={() => host('askMic')} />
        <SheetRow icon={<I n="cam" s={22} />} label="Ask to turn on cameras" onClick={() => host('askCam')} />
      </>}
      {teacher && call.classId && <NotHere s={s} call={call} />}
    </PhoneSheet>
  );
}
