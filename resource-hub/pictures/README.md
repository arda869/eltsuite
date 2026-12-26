# Pictures for the Resource Hub worksheets

A worksheet that is waiting for its pictures is in `resource-hub/redo`. `list.json` here has every picture it needs. When they
are all saved, one script puts them into the worksheet and writes the finished file to `resource-hub/prepared`.

Each entry in `list.json`:

- `file`: where to save the picture, inside this folder, with exactly this name (`052/hat-flower.png`).
- `widthMm`, `heightMm`: its place on the printed page.
- `shows`: its description for people who can't see it. The picture has to match it.
- `draw`: what to draw.
- `ids`: the places it goes to. Leave these alone.

## The style

- Black ink line drawings on pure white, with a few solid black areas and a little hatching for shade. No grey washes, colour,
  frame, background or shadow on the ground.
- Friendly and clear, for adults and teenagers. Never cartoonish or babyish.
- The same pen everywhere. Small pictures print at about 18 mm, so use thick, simple lines and few details.
- One thing in the middle, filling the picture. No words, letters or numbers, unless `draw` asks for them.
- People are invented and not based on anyone real. No logos, brands or flags.
- “The same … as” means exactly that: start from the other finished drawing and change only what `draw` says. Learners have to
  spot that one difference, so size, angle and line must not change.

## The files

PNG, white background, at least 40 pixels for each millimetre on small pictures (18 × 16 mm is 720 × 640 or more) and
1,600 pixels wide or more for scenes. Empty edges are cut off for you.

## Putting them in

```
node scripts/hub-put-pictures.mjs --check       # says what is missing or won't do
node scripts/hub-put-pictures.mjs               # makes the finished worksheets
```

A worksheet with a picture missing is left as it is.
