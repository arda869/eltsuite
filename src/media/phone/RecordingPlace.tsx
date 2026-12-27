import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Loader } from '../../components/Loader';
import { useAuth } from '../../lib/auth';
import { PHONE } from '../../lib/useMedia';
import { SoundStudio, SoundUploadStudio } from '../../pages/Studio';
import { PhoneListen } from './PhoneListen';
import { PhoneRecorder } from './PhoneRecorder';

// A recording's address: on a phone, a recorder and a player; anywhere else, the Recording editor.
// Settled as it opens, so turning the phone or making the window narrower never puts one in place of the other mid-take.
export default function RecordingPlace({ fresh }: { fresh?: boolean }) {
  const { key } = useLocation();
  return <Place key={fresh ? key : 'saved'} fresh={fresh} />;
}
function Place({ fresh }: { fresh?: boolean }) {
  const [phone] = useState(() => window.matchMedia(PHONE).matches), [query] = useSearchParams(), { user } = useAuth(), { pathname } = useLocation();
  // Speech and songs are made in their own windows, which open over the editor.
  if (!phone || query.get('start')) return fresh ? <SoundUploadStudio /> : <SoundStudio />;
  if (!user) return <Loader label="One moment…" />;
  return fresh ? <PhoneRecorder uid={user.uid} /> : <PhoneListen key={pathname} uid={user.uid} />;
}
