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

## Flags

`flag(field, ...parts)` cuts the design to a soft-cornered cloth and bends it into one wave. Draw it flat, 58 × 40 from
0, 0, with `bar`, `on` (any polygon) and `badge` (a small drawing that leans with the cloth).

- Work from the country's own published description of its flag. Keep the order, the proportions and which way round it
  goes. Colours are the nearest in our palette.
- Arms and small writing become their simplest true shape: the right outline and the right colours, no words. Brazil's
  band has no motto for this reason.
- Square, tall and pennant flags (Switzerland, Nepal) still use the 58 × 40 space.
- A flag is a fact, not a decoration. Have somebody check each batch against the official descriptions.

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
   twice, and lists files over 1.2 KB. A little over is fine for people and flags; anything else is too detailed.
5. `node scripts/emoji/look.mjs sheet.png Faces` and look at the sheet. Then `… sheet.png Faces 220` to look for faults.
6. Redraw what is weak. Three rounds is normal. Ask: would I know it at 20 px without its name? Is it lopsided? Is it
   prettier than it is clear? Does it look like its neighbours' cousin?

Two filled paths of the same colour next to each other become one path. That is safe, and drawings don't need to think
about it. Nothing here uses ids, clip paths, masks or styles, so any file can be placed straight in a page.

## The rest of the list

The official list has about 1,920 emoji without skin tones, and about 2,000 more with them. The total was counted with
Unicode 17 data; the numbers for each group are close, not exact. 134 are drawn (and 10 skin tones).

| Group | In the list | Drawn | From parts | To draw |
| --- | ---: | ---: | ---: | ---: |
| Faces, cats, monkeys and hearts | 170 | 57 | 70 | 43 |
| People and body | 388 | 20 | 250 | 118 |
| Animals and nature | 161 | 12 | 9 | 140 |
| Food and drink | 131 | 14 | 7 | 110 |
| Travel, places, sky and time | 219 | 12 | 60 | 147 |
| Activities | 85 | 2 | 6 | 77 |
| Objects | 266 | 10 | 36 | 220 |
| Symbols | 224 | 3 | 175 | 46 |
| Flags | 270 | 4 | 180 | 86 |
| **Together** | **1,914** | **134** | **793** | **987** |

**From parts** means a line or two of code with what the kit has, or a set made in one go:

- **Skin tones, about 2,000 files:** `tones: true`. Two people with two tones (handshakes, couples) need a drawing that
  takes two skins; the kit makes one tone at a time today.
- **People by job:** 16 jobs × woman, man, person. Draw each job's clothes and thing once. The same goes for gestures
  and sports, which come in threes, and for people facing right (`flip`).
- **Families and couples:** `person` at two sizes, as in the family that is here. The four newer family signs are plain
  shapes, not people.
- **Faces:** most are new mixes of `EYES`, `MOUTHS` and `BROWS`. The nine cats are the cat's head with those parts.
- **Hearts, books, circles, squares, medals:** one drawing in several colours.
- **24 clocks, 13 moons, the weather, speakers, letterboxes, batteries:** one drawing with one part that changes.
- **Signs:** a rounded tile with an arrow, a letter or a zodiac sign on it. Draw a small alphabet of lines first.
- **Flags:** bars, crosses, discs, stars and crescents. About 86 also need an emblem drawn.

### Batches

Do them in this order: it is the order people will miss them in.

1. **Faces and hearts** (113): the rest of the faces, cats, monkeys, hearts, 💥 💤 💬. Learn the kit here.
2. **Hands and body** (about 60): the other hands, then `tones: true` for every hand.
3. **School and office** (about 110): books, paper, writing, computers, phones, post, light, sound, money.
4. **Celebrations, sports, games, arts** (83).
5. **Food and drink** (117).
6. **Animals** (about 115), then **plants** (about 35).
7. **People 1** (about 120): ages, hair, gestures and jobs. First add standing figures and two skins to the kit.
8. **People 2** (about 190): activities, sports, fantasy, families, couples, facing right.
9. **Transport and places** (about 130), then **sky, weather and time** (about 75).
10. **Clothes, tools, medicine, household** (about 145).
11. **Symbols** (221): the alphabet of lines first.
12. **Flags 1** (about 180): from bars, stars and crosses. **Flags 2** (about 86): with emblems.

After each batch, look at the whole set together, not only the new ones, and redraw the weakest five.
