import { Link } from 'react-router-dom';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';

/** A wrong address while signed in: the app’s own bar, so nobody thinks they’ve been signed out. */
export function NotFound() {
  return (
    <div className="shell">
      <TopBar app="home" title="Page not found" />
      <PageFrame className="nf-page">
        <h1>We couldn’t find that page.</h1>
        <p>It may have moved, or the link may be an old one.</p>
        <Link className="btn primary" to="/">Go to Home</Link>
      </PageFrame>
    </div>
  );
}
