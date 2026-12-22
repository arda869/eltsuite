import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';

/** Legacy links stay resolvable without offering a new standalone Games app. */
export function GamesRetiredPage() {
  return <div className="shell"><TopBar app="files" title="Games" path={[{ label: 'My Files', to: '/my-files' }]} /><main className="dp-msg"><h1>Games are no longer offered</h1><p>Lessons no longer hold games. Your quiz sets are still in My Files, and you can play them with your class as a normal quiz. Scores from past games stay in your class’s progress.</p><Link className="btn primary" to="/my-files">Open My Files</Link></main></div>;
}
