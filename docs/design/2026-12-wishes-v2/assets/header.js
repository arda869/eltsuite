// Uncontrolled Practice header art. Each drawing is a 600 × 200 cover, like the class cover presets in
// src/components/Covers.tsx (same greys, one colour), so it drops into the existing band and fade.
const LEVELS = [['A1', 'Coral', '#D77869'], ['A2', 'Amber', '#D6A04B'], ['A2/B1', 'Sage', '#83A47D'], ['B1', 'Lagoon', '#529C9B'], ['B2', 'Cornflower', '#738DC0'], ['C1', 'Orchid', '#A07BAC']];
const G1 = '#ecebe7', G2 = '#dedbd5', G3 = '#c9c5be', G4 = '#a9a49d';
const mix = (c, p) => `color-mix(in srgb, ${c} ${p}%, white)`;
const grey = c => '#6e6a64';

// The white chip covers the lower half of the picture (x > 170, y > 98 in cover units) and the fade
// washes out x < 195, so each idea lives in the upper band: x 200–540, y 0–96.
const ART = {
  // Step outside: a door left open at the top right; its light and a line of steps lead out to the left.
  door(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <path d="M372 99 L448 99 L330 200 L90 200 Z" fill="${mix(c, 40)}"/>
    <path d="M90 99 h470" stroke="${G2}" stroke-width="5"/>
    <rect x="372" y="-4" width="76" height="103" fill="${mix(c, 34)}"/>
    <path d="M384 99 L436 99 L440 60 L380 60 Z" fill="${mix(c, 58)}"/>
    <path d="M372 -4 v103 M448 -4 v103 M372 -2 h76" stroke="${G3}" stroke-width="9" fill="none"/>
    <path d="M448 0 L496 -8 L496 112 L448 99 Z" fill="#fff" stroke="${G3}" stroke-width="2.5"/>
    <circle cx="486" cy="54" r="4.5" fill="${c}"/>
    <g fill="${c}"><ellipse cx="342" cy="92" rx="11" ry="4.2"/><ellipse cx="300" cy="86" rx="11" ry="4.2" opacity=".82"/><ellipse cx="258" cy="92" rx="11" ry="4.2" opacity=".66"/><ellipse cx="216" cy="86" rx="11" ry="4.2" opacity=".5"/></g>
    <circle cx="536" cy="34" r="14" fill="${c}" opacity=".9"/>`;
  },
  // Take off: a paper plane climbs away, its looping dotted flight its own.
  plane(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <path d="M150 96 C 200 96, 236 86, 250 64 C 266 38, 316 40, 312 70 C 308 96, 352 90, 410 50" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/>
    <path d="M410 50 L530 4 L476 92 Z" fill="#fff"/><path d="M410 50 L530 4 L456 68 Z" fill="${G2}"/><path d="M456 68 L530 4 L476 92 Z" fill="${mix(c, 55)}"/>
    <path d="M456 68 L462 98 L476 92" fill="${c}"/>
    <circle cx="560" cy="70" r="12" fill="${c}" opacity=".85"/>`;
  },
  // Open mic: a microphone in a beam of light. The floor is the learners’.
  mic(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <path d="M398 0 L452 0 L540 200 L310 200 Z" fill="${mix(c, 26)}"/>
    <path d="M425 70 L425 200" stroke="${G4}" stroke-width="6"/>
    <rect x="408" y="12" width="34" height="56" rx="17" fill="${c}"/>
    <path d="M408 32 h34 M408 44 h34" stroke="#fff" stroke-width="2.5" opacity=".6"/>
    <path d="M398 50 a27 27 0 0 0 54 0" fill="none" stroke="${G4}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M478 30 q12 14 0 28 M492 22 q20 22 0 44" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" opacity=".7"/>`;
  },
};

// The band: today’s architecture (Name, title, cover with 28% fade, brand chip with class · level),
// with the collection’s kicker above the title and the level as a coloured tab with its name in text.
function upBand({ art = 'door', level = 'B1', colour = '#529C9B', mono = false, title = 'Plans for the weekend', cls = 'Evening group', collection = true, org = false } = {}) {
  const c = mono ? grey(colour) : colour;
  const cover = (collection ? ART[art](c) : coverWaves(c));
  return `<header class="band upb ${mono ? 'bw' : ''}">
    <div class="bl"><div class="nb">Name</div>
      <div>${collection ? `<div class="up-kick"><span class="up-mark" style="background:${c}"></span>Uncontrolled Practice</div>` : ''}<div class="tt">${title}</div></div></div>
    <div class="br"><div class="cov"><svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice">${cover}</svg></div>
      <div class="chip upchip">${collection ? `<span class="lvl" style="background:${c}">${level}</span>` : ''}<span class="chip-in"><span class="logo">${org ? '<span class="orglogo">Lingua House</span>' : MARK(mono ? '#3b3833' : '#d98f63') + 'ELT Suite'}</span><span class="kicker">${cls} · ${level}</span></span></div></div>
  </header>`;
}
function coverWaves(c) {
  return `<rect width="600" height="200" fill="#ecebe7"/><path d="M0 120 C100 90 200 150 300 120 S500 90 600 120 V200 H0z" fill="#dedbd5"/><path d="M0 150 C120 125 220 175 330 148 S520 125 600 150 V200 H0z" fill="${mix(c, 45)}"/><path d="M0 175 C110 160 240 195 360 172 S530 160 600 178 V200 H0z" fill="${c}"/><circle cx="500" cy="55" r="24" fill="${c}" opacity=".85"/>`;
}
