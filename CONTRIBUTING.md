# Contributing

There is nothing to install. With Node 20 or newer:

```bash
npm test        # well under a minute
npm run demo    # writes every image to .demo/, no token needed
npm run site    # the playground on http://localhost:8797, reload to see your changes
```

## Add an animal

Animals live in [`src/sprites.js`](src/sprites.js). Each one is two grids of letters, where every letter is a pixel and `.` is nothing:

```js
head: [
  ".H...H.",   // H  horns
  ".HK.KH.",   // K  outline
  "KKWWWKK",   // W  coat
  "KWWWBBK",   // B  patches
  ".KEWEBK",   // E  eyes
  ".KWWWWK",
  ".KPPPPK",   // P  snout
  ".KPKPKK",
  "..KKKK.",
],
```

1. Draw a head, 7 wide by 9 tall, facing left. It moves on its own, which is how animals graze.
2. Draw a body, 17 wide by 15 tall. It sits just behind the head.
3. Add `says`: what it says on the way up.
4. Add a small head, 7 wide by 6 tall, to `LIFE`. That is the counter on the scoreboard.
5. Add the name to the `animal` line in `action.yml`, then run `npm test`. It checks every theme with your animal.

Use `W` for the main coat, because the `herd` image dyes that letter in each language's colour.

## Add a theme

Themes live in [`src/themes.js`](src/themes.js): one set of colours for dark mode and one for light. `grass` goes from an empty day to a very busy one, and the five shades need to be easy to tell apart. The tests check that small text has enough contrast.

A theme can also bring its own drawing code. `observatory` does: it lists the images it has in `panels`, and [`src/panels/observatory.js`](src/panels/observatory.js) draws them.

## Change the game

The rules are in [`src/game.js`](src/game.js), which knows nothing about screens, and the drawing is in [`site/scene.js`](site/scene.js). It uses your animals and themes as they are. `npm test` flies a hundred rounds with the players in [`scripts/pilots.mjs`](scripts/pilots.mjs) and fails when a careless one takes much more or less than a third of the year. `node scripts/clip.mjs` films both clips in the README again, the wide one and the close-up for phones.

## Pull requests

CI also opens the images and the playground in Chromium, Firefox and WebKit. The top of [`scripts/browsers.mjs`](scripts/browsers.mjs) says how to run that yourself, which you rarely need.

Put a picture of the result in the pull request, dark and light. Run `node scripts/assets.mjs` if you changed how something existing looks, so the README stays true.
