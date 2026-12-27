import { useEffect, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { openMaker } from './maker';

// The older address of a new listening or song, /media/recording/new?start=speech (or song): it opens over Media
// Editor's own page, on a phone too.
export function StartMaker({ children }: { children: ReactNode }) {
  const [query] = useSearchParams(), { user } = useAuth(), start = query.get('start'), kind = start === 'speech' ? 'listening' : start === 'song' ? 'song' : null;
  useEffect(() => { if (kind && user) openMaker(kind, { into: 'files', classId: `user:${user.uid}` }); }, [kind, user]);
  return kind ? <Navigate to="/media" replace /> : <>{children}</>;
}
