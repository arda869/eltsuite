import { Link } from 'react-router-dom';
import { MainButton } from './PublicSite';
import './home-rest.css';

// 2.11 Closing, on the homepage and the Tour.
export function Closing() {
  return (
    <section className="hc" aria-labelledby="hc-title">
      <h2 id="hc-title">Teach the way you already do, with everything in one place.</h2>
      <MainButton />
      <div className="hc-signed">
        {/* Arda’s photo goes here once supplied (spec D.05): a neutral circle until then. */}
        <span className="hc-photo" role="img" aria-label="Arda" />
        <p>I built ELT Suite for teachers like you. I’d love to hear what you think. — Arda</p>
      </div>
      <Link className="hc-story" to="/about">Read my story</Link>
    </section>
  );
}
