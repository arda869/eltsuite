// Uncontrolled Practice header art. Each drawing is a 600 × 200 cover, like the class cover presets in
// src/components/Covers.tsx (same greys, one colour), so it drops into the existing band and fade.
const LEVELS = [['A1', 'Coral', '#D77869'], ['A2', 'Amber', '#D6A04B'], ['A2/B1', 'Sage', '#83A47D'], ['B1', 'Lagoon', '#529C9B'], ['B2', 'Cornflower', '#738DC0'], ['C1', 'Orchid', '#A07BAC']];
const G1 = '#ecebe7', G2 = '#dedbd5', G3 = '#c9c5be', G4 = '#a9a49d';
const mix = (c, p) => `color-mix(in srgb, ${c} ${p}%, white)`;
const grey = c => '#6e6a64';

// The white chip covers the lower half of the picture (x > 170, y > 98 in cover units) and the fade
// washes out x < 195, so each idea lives in the upper band: x 200–540, y 0–96.
const ART = {
  // Tangle: three lines run straight and evenly spaced (controlled practice), then break free and
  // knot together (learners using the language their own way). Lines keep to the upper band.
  tangle(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M140 26 H312 C 344 26, 360 40, 372 62 C 386 88, 420 92, 428 64 C 436 36, 400 22, 392 46 C 384 72, 430 96, 462 70 C 486 50, 470 14, 500 12 C 530 10, 534 52, 512 58 C 494 62, 498 30, 540 26 C 566 24, 572 46, 600 40" stroke="${G4}" stroke-width="5.5"/>
      <path d="M140 72 H300 C 334 72, 346 52, 360 34 C 378 10, 414 6, 420 30 C 426 54, 392 62, 396 40 C 400 14, 446 18, 452 44 C 458 72, 488 86, 504 66 C 520 46, 494 32, 486 52 C 476 78, 528 94, 560 70 C 580 56, 590 76, 600 84" stroke="${G3}" stroke-width="5.5"/>
      <path d="M140 49 H322 C 352 49, 360 70, 382 76 C 410 84, 418 42, 398 30 C 376 16, 360 50, 390 58 C 424 68, 446 22, 476 28 C 506 34, 488 78, 462 74 C 438 70, 462 40, 500 44 C 536 48, 520 92, 548 90 C 572 88, 566 56, 590 50" stroke="${c}" stroke-width="6.5"/>
    </g>`;
  },
  // Outside the gap, proposed: "Breakout". Two lines of worksheet text with an empty gap in the
  // second. The answer has left the gap: a coloured line climbs out of it, loops once (the family
  // likeness with Tangle) and becomes a speech bubble. Kept to x 150–550, y 8–92 so no box crops it.
  breakout(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <g transform="translate(46 10) scale(.82)">
    <g stroke-linecap="round" fill="none">
      <path d="M150 30 H196 M210 30 H268 M282 30 H318 M332 30 H372" stroke="${G2}" stroke-width="9"/>
      <path d="M150 70 H186 M200 70 H244 M344 70 H388" stroke="${G3}" stroke-width="9"/>
      <path d="M258 76 H330" stroke="${G4}" stroke-width="4"/>
      <path d="M294 74 C 298 52, 322 34, 344 42 C 368 52, 356 84, 334 74 C 312 64, 340 22, 392 24 C 422 26, 438 38, 458 40" stroke="${c}" stroke-width="6.5" stroke-linejoin="round"/>
    </g>
    <circle cx="294" cy="75" r="5" fill="${c}"/>
    <path d="M472 10 h62 a14 14 0 0 1 14 14 v20 a14 14 0 0 1 -14 14 h-46 l-16 12 v-12 a14 14 0 0 1 -14 -14 v-20 a14 14 0 0 1 14 -14 z" fill="${c}"/>
    <g fill="#fff"><circle cx="487" cy="34" r="4"/><circle cx="503" cy="34" r="4"/><circle cx="519" cy="34" r="4"/></g>
    </g>`;
  },
  // Outside the gap, alternative: "Word out". A dashed gap, open on its right side; words leave it and
  // grow as they go, the last one in the level colour.
  wordout(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <g transform="translate(46 10) scale(.82)">
    <path d="M300 22 H220 a12 12 0 0 0 -12 12 V70 a12 12 0 0 0 12 12 H300" fill="none" stroke="${G4}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round"/>
    <path d="M230 64 H286" stroke="${G3}" stroke-width="4" stroke-linecap="round"/>
    <rect x="316" y="42" width="44" height="22" rx="11" fill="${mix(c, 45)}"/>
    <rect x="376" y="34" width="62" height="34" rx="17" fill="${mix(c, 70)}"/>
    <rect x="456" y="20" width="92" height="56" rx="28" fill="${c}"/>
    <path d="M478 42 H526 M478 56 H510" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    </g>`;
  },
  // Outside the gap, alternative: "Two voices". A grey bubble still holds the exercise's blank; a
  // coloured one answers in free handwriting.
  voices(c) {
    return `<rect width="600" height="200" fill="${G1}"/>
    <g transform="translate(46 10) scale(.82)">
    <path d="M216 12 h108 a14 14 0 0 1 14 14 v28 a14 14 0 0 1 -14 14 h-80 l-16 12 v-12 h-12 a14 14 0 0 1 -14 -14 v-28 a14 14 0 0 1 14 -14 z" fill="#fff" stroke="${G3}" stroke-width="3"/>
    <path d="M226 32 H264 M276 50 H318" stroke="${G3}" stroke-width="6" stroke-linecap="round"/><path d="M226 50 H266" stroke="${G4}" stroke-width="3" stroke-linecap="round"/>
    <path d="M378 24 h150 a18 18 0 0 1 18 18 v28 a18 18 0 0 1 -18 18 h-12 v14 l-18 -14 h-120 a18 18 0 0 1 -18 -18 v-28 a18 18 0 0 1 18 -18 z" fill="${c}"/>
    <path d="M384 46 c 10 -8, 18 8, 28 0 s 18 8, 28 0 s 18 8, 28 0 s 18 8, 28 0 M384 66 c 10 -8, 18 8, 28 0 s 18 8, 28 0 s 18 8, 28 0" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".92"/>
    </g>`;
  },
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
// with the collection’s name in the brand chip (“Uncontrolled Practice by ELT Suite”, the name said once) and the level as a coloured tab with its name in text.
// The small mark beside the collection name: the same idea, three lines running straight, then one loop.
function TANGLEMARK(c) {
  return `<svg class="up-mark" viewBox="0 0 24 16" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-width="2.2"><path d="M1 4h8c4 0 5 8 9 8 3 0 3-5 0-5-3 0-2 6 5 7" stroke="${c}"/><path d="M1 8h7" stroke="#a9a49d"/><path d="M1 12h6" stroke="#c9c5be"/></g></svg>`;
}
function upBand({ art = 'tangle', level = 'B1', colour = '#529C9B', mono = false, title = 'Plans for the weekend', cls = 'Evening group', collection = true, org = false } = {}) {
  const c = mono ? grey(colour) : colour;
  const cover = (collection ? ART[art](c) : coverWaves(c));
  return `<header class="band upb ${mono ? 'bw' : ''}">
    <div class="bl"><div class="nb">Name</div>
      <div><div class="tt">${title}</div></div></div>
    <div class="br"><div class="cov"><svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice">${cover}</svg></div>
      <div class="chip upchip">${collection ? `<span class="lvl" style="background:${c}">${level}</span>` : ''}<span class="chip-in">${collection ? '<span class="up-line"><b class="up-name">Uncontrolled Practice</b><span class="up-by">by</span></span>' : ''}<span class="logo">${org ? '<span class="orglogo">Lingua House</span>' : MARK(mono ? '#3b3833' : '#d98f63') + 'ELT Suite'}</span><span class="kicker">${cls} · ${level}</span></span></div></div>
  </header>`;
}
function coverWaves(c) {
  return `<rect width="600" height="200" fill="#ecebe7"/><path d="M0 120 C100 90 200 150 300 120 S500 90 600 120 V200 H0z" fill="#dedbd5"/><path d="M0 150 C120 125 220 175 330 148 S520 125 600 150 V200 H0z" fill="${mix(c, 45)}"/><path d="M0 175 C110 160 240 195 360 172 S530 160 600 178 V200 H0z" fill="${c}"/><circle cx="500" cy="55" r="24" fill="${c}" opacity=".85"/>`;
}
