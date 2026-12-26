# Our emoji: how to draw them

Every emoji on the site is our own drawing. This file is the whole style: follow it and your drawing will sit next
to the others without anyone seeing where one hand stopped and another began.

- `kit.mjs` has the colours, the shapes and the shared parts.
- `draw/<group>.mjs` has the drawings, as short lines of code.
- `make.mjs` writes `public/emoji/<code>.svg`. `shrink.mjs` makes each file small.
- `look.mjs` makes a contact sheet and says which drawings sit badly in their square.

**Draw from the real thing.** Never open, copy, trace or adapt another emoji set or icon library, not even to check.
Look at photographs, or at the object on your desk, and decide the three or four things that make it itself.

## The look

1. **Flat, warm and full of colour.** No gradients, no shine, no shadows on the ground, no black outlines.
2. **At most three tones for each part:** a light, a base and one deep. Most parts need two.
3. **The light comes from above.** Solid things have a deeper lower edge, 2 to 3 px thick: `pebble`, `ball`, or
   `lifted` for any shape. When a thing is turned, its deep edge still goes underneath.
4. **Soft corners.** Boxes have a radius of at least 2 px, lines have round ends, points are rounded with `PS`.
5. **Features are ink** (`#2f2a26`): eyes, mouths, clock hands. Insides of mouths are `wine`.
6. **Few parts, all large.** If a detail disappears at 20 px, it must not be missed there. No line thinner than 1.8 px,
   and none thinner than 3 px if the meaning depends on it.
7. **One idea for each emoji.** Recognisable first, then friendly. Leave out anything that needs explaining.

Our faces are not circles. They are a **pebble**: a circle pressed very slightly towards a square, like the tiles of our
app icons. Animal heads use the same shape. Things that are truly round (a globe, a clock, the sun) use `ball`.

## The square

- The drawing is 64 × 64. Keep 3 px clear on every side. Thin tips, tears, rays and fingers may go to 2 px.
- Fill the square: the longer side is 54 to 58 px. Faces and round heads are 58 px. `look.mjs` lists drawings that are
  small, off centre or too near the edge.
- Centre what the eye sees, not the numbers. People stand on the bottom, at y 61.

## Colours

Use the names in `COLOURS`, never a hex. Families have a base, and some have a light (`.l`) and a deep (`.d`).

| Family | For |
| --- | --- |
| honey, honey.l, honey.d | faces and hands with no tone chosen, gold, cheese, paper pads |
| orange, orange.d | cats and foxes, brick, rays, marks of sound and surprise |
| red, red.d | hearts, apples, roofs, crosses |
| pink, pink.l | tongues, cheeks, icing, blossom |
| purple, purple.l, purple.d | sleeves, wings, music things |
| blue, blue.l, blue.d | water, sky, glass, screens, marks of movement |
| teal, teal.d | sleeves, cups, doors, frames |
| green, green.l, green.d | plants, ticks, boards |
| brown, brown.l, brown.d | hair, wood, bread, fur, eyebrows |
| grey, grey.l, grey.d | metal, cloud, stone |
| cream | white things: teeth, paper, plates |
| ink, coal, wine, blush | features, large black areas, mouths, warm cheeks |

- **On every background.** A drawing has to read on white, on `#f4f4f3` and on `#1f1d1b`. So **cream never makes the outer
  edge** (give it a `grey`, `grey.l` or `purple.l` edge) and **ink never does either** (use `coal`).
- Two neighbours never have the same tone. Something in front of its own colour gets a thin deep edge: `edged`.
- Real colours win. A banana is honey, not purple. When a thing can be any colour, choose the one its neighbours in the
  picker don't have.
- If a colour is really missing, add one to the kit and this table. Never put it in one drawing.

**Skin.** `SKINS` has the default honey and the five tones, each with its deep tone. Any drawing that shows skin takes
`[base, deep]` and uses nothing else for skin. Hair is brown, orange, grey or coal, and never ink.

## Faces

`face({ eyes, mouth, brows, cheek, skin, shift, tilt, on })`. Name a part, or give your own.

- Eyes stand on y 27, 10 px each side of the middle. The mouth's middle is y 41. Cheeks are on y 37.5.
- Eyes and mouth do the work. Add eyebrows only when they change the feeling. Brows are `brown.d`; the angry ones are ink.
- Give the face something to do: a tilt of 5 or 6 degrees for mischief, features moved 3 or 4 px towards what it looks at.
- Two faces in the list must never look alike at 20 px. Put yours next to its neighbours before you call it finished.
- A hand on a face is honey with a deep edge, and it leaves both eyes, or the mouth, in sight.
- `red`, `orange`, `green` and `blue` faces are only for anger, sickness, cold and heat.

## Hands

`palm` is open, `flat` has its fingers together, and `draw/hands.mjs` has the fist, the pointing hand and the ring.

- Fingers are 8 to 9.5 px thick on a full-size hand, with round ends and different lengths. Four fingers and a thumb,
  or fewer if they are folded, never more. Count them.
- Folded fingers are parted by deep lines 1.9 px thick.
- A hand that shows its wrist ends in a sleeve: `cuff`, in teal, blue or purple. Two people have two sleeve colours.
- Movement is drawn with `marks`: blue for moving, orange for sound and joy.
- One finger alone must be the index finger beyond doubt: it stands at the edge of the fist, never in its middle.

## People

`person({ skin, hair, colour, top, collar, over })` is a head and shoulders. A job is what they wear and one thing they
hold or stand before, not a different face. Women, men and people differ in hair and in clothes only a little, and the
person in the middle has the `bob`. Give each of the three another top colour. Never use a tone, a dress or a shape of
eyes as a joke or a stand-in for a country.

## Animals, food, things

- **Animals:** a head from the front if the list means the face, the whole animal from the side if it means the animal.
  Eyes are plain ink ovals. What makes the animal is its ears, muzzle and markings.
- **Food:** the ripe, whole, ordinary one. Bread and pastry are `honey.d` and `brown.l`, never grey.
- **Things:** from the front or the side. No perspective, except long thin things, which lie at 45 degrees with their
  point at the bottom left.
- **Letters and numbers** are drawn as lines with round ends. No text elements and no fonts.
- **No brands**, logos or real products.

## Teaching

`draw/teaching.mjs` has our own emoji for lessons and the staffroom. They have no place in Unicode. Each has a code of
ours (`ee10` on) from the table the app reads, `functions/emoji/teaching.js`, with its name and words. A code is stored in
people's messages: never give one to another drawing. To add one, add a line to the table and a drawing.

## Adding a drawing

1. Find the code points and join them with `-`, in small letters, **without `fe0f`**: ❤️ is `2764`,
   👩‍🏫 is `1f469-200d-1f3eb`.
2. Add a line to its group in `draw/`. The key is the code, a space and a plain name in British English.

   ```js
   '1f34e red apple': S('M32 19c0-5 1.5-9 4.5-12', 'brown.d', 3.6) + lifted((c) => P('M32 19c…z', c), ['red', 'red.d']),
   '1f44d thumbs up': { draw: ([base, deep]) => …, tones: true },   // also makes the five skin tones
   ```

3. Curves are easiest with small-letter path commands. Arcs must be round (both radii the same).
4. `node scripts/emoji/make.mjs` writes the files. It stops at a colour that doesn't exist, text, ids or a code drawn
   twice, and lists files over 1.2 KB. A little over is fine for people; anything else is too detailed.
5. `node scripts/emoji/look.mjs sheet.png Faces` and look at the sheet. Then `… sheet.png Faces 220` to look for faults.
6. Redraw what is weak. Three rounds is normal. Ask: would I know it at 20 px without its name? Is it lopsided? Is it
   prettier than it is clear? Does it look like its neighbours' cousin?

Two filled paths of the same colour next to each other become one path. That is safe, and drawings don't need to think
about it. Nothing here uses ids, clip paths, masks or styles, so any file can be placed straight in a page.

## What is drawn

Every emoji in the official list and all their skin tones, except flags, and our own Teaching group. Flags are left to
people's own devices: they are sensitive, and nobody should have to check ours. After a new Unicode version, draw what is
new, look at the whole set together, not only the new ones, and redraw the weakest.
