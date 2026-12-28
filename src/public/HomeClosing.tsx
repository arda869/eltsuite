import { MainButton } from './PublicSite';
import './home-rest.css';

// 2.11 Closing, on the homepage and the Tour.
export function Closing() {
  return (
    <section className="hc" aria-labelledby="hc-title">
      <h2 id="hc-title">Try ELT Suite with your next lesson.</h2>
      <MainButton />
      <p className="hc-signed">I built ELT Suite for teachers like you. I’d love to hear what you think. — Arda</p>
    </section>
  );
}
