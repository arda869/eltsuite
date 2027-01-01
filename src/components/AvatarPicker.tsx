import { Window } from './Window';
import { teacherSaid } from '../lib/teacherName';
import { usePhotos } from './phone/Photos';
import { whyNotPicture } from '../lib/picturePrepare';
import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { chooseAvatar, useClaims } from '../lib/avatars';
import { AVATARS, Avatar, photoKey, savePhoto } from './avatars';

// Choose a profile picture. Pictures someone else in the class already uses can't be chosen.
export function AvatarPicker({ classIds, onClose }: { classIds: string[]; onClose: () => void }) {
  const { user, profile, setAvatarLocal } = useAuth();
  const claims = useClaims(classIds);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const mine = profile?.avatar;
  const taken = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of Object.values(claims)) for (const cl of c) if (cl.uid !== user?.uid) m[cl.key] = cl.name;
    return m;
  }, [claims, user?.uid]);
  const name = profile?.role === 'learner' ? profile.displayName : teacherSaid(user);
  // Teachers can always use a photo; learners when their class allows it.
  const [photosOk, setPhotosOk] = useState(profile?.role !== 'learner');
  useEffect(() => {
    if (profile?.role !== 'learner') return;
    getDoc(doc(db, 'classes', profile.classId))
      .then((s) => setPhotosOk(s.data()?.profile?.photos === true))
      .catch(() => {});
  }, [profile]);
  const teacher = profile?.role !== 'learner';
  const upload = async (f: File) => {
    if (!user) return;
    setBusy('photo');
    setErr('');
    try {
      await savePhoto(user.uid, f);
      await pick(photoKey(user.uid), true);
    } catch (e) {
      setErr(whyNotPicture(e, 'We couldn’t use that photo. Try another one.'));
    } finally {
      setBusy('');
    }
  };

  const photos = usePhotos(([f]) => void upload(f), { title: 'Your photo', front: true });

  async function pick(k: string, force = false) {
    if (!user || taken[k] || (busy && !force)) return;
    setBusy(k);
    setErr('');
    try {
      await chooseAvatar(user.uid, classIds, k, mine, { name, learnerId: profile?.role === 'learner' ? profile.learnerId : undefined });
      setAvatarLocal(k);
    } catch (e) {
      setErr((e as Error).message === 'taken' ? 'Someone has just chosen that picture. Choose another one.' : 'We couldn’t change your picture. Try again.');
    } finally {
      setBusy('');
    }
  }

  const photo = photosOk && (
    <div className="av-photo-row">
      <button type="button" className={'av-opt av-upload' + (mine?.startsWith('photo:') ? ' on' : '')} onClick={() => photos.open()} disabled={!!busy}>
        {mine?.startsWith('photo:') ? <Avatar k={mine} size={52} /> : <span className="av-plus">+</span>}
        <span className="av-label">{busy === 'photo' ? 'Adding…' : mine?.startsWith('photo:') ? 'Change photo' : 'Your photo'}</span>
      </button>
      <span className="hint">Your photo is cropped to a circle{teacher ? '.' : ', and everyone in your class sees it.'}</span>
      {photos.fields}
    </div>
  );
  return (
    <Window steady title="Choose your picture" label="Choose a profile picture" sub={teacher ? 'Colleagues and learners see this.' : 'Everyone in your class has a different one.'} size="md" className="av-dialog" initial="window" onClose={onClose} contained
      actions={<button type="button" className="btn" onClick={onClose}>{mine ? 'Done' : teacher ? 'Cancel' : 'Later'}</button>}>
      <Avatar k={mine} name={name} size={56} />
      {teacher && photo}
      <div className="av-grid" role="radiogroup" aria-label="Pictures">
          {AVATARS.map((a) => {
            const t = taken[a.key];
            return (
              <button key={a.key} type="button" role="radio" aria-checked={mine === a.key} disabled={!!t || !!busy} className={'av-opt' + (mine === a.key ? ' on' : '') + (t ? ' taken' : '')} title={t ? `${a.label} · ${t} has this one` : a.label} onClick={() => pick(a.key)}>
                <Avatar k={a.key} size={52} />
                <span className="av-label">{t ? 'Taken' : a.label}</span>
              </button>
            );
          })}
        </div>
        {!teacher && photo}
        {err && <span className="error">{err}</span>}
    </Window>
  );
}
