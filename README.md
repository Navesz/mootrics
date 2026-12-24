<div align="center">

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/abduction-phone-light.svg">
  <source media="(max-width: 600px)" srcset="docs/img/abduction-phone-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/img/abduction-light.svg">
  <img src="docs/img/abduction-dark.svg" width="100%" alt="A contribution graph drawn as a pasture. A UFO flies over it and beams up one cow at a time.">
</picture>

# mootrics

**Your contribution graph is a pasture. Something is stealing the cows.**

[**See your own field**](https://navesz.github.io/mootrics/) · [Fly the UFO](https://navesz.github.io/mootrics/?play=1) · [Add it to your profile](#add-it-to-your-profile) · [Themes](#themes) · [Draw a new animal](CONTRIBUTING.md)

</div>

The greener the day, the taller the grass. Cows graze on your busiest days, a UFO takes them one by one and reads out what you did that day, and then they all come back by parachute.

It is one animated SVG for your GitHub profile README. A GitHub Action draws it in your own repository, so there is no server that can go down and nothing to sign up for. Dark mode is night, light mode is a sunny day, and phones get their own close-up.

## Fly the UFO yourself

<a href="https://navesz.github.io/mootrics/?play=1"><picture><source media="(max-width: 600px) and (prefers-reduced-motion: reduce) and (prefers-color-scheme: light)" srcset="docs/img/game-phone-light.png"><source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="docs/img/game-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/img/game-phone.gif"><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: light)" srcset="docs/img/game-light.png"><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/game-dark.png"><img src="docs/img/game.gif" width="100%" alt="The game: a UFO lifts cows off a year of contributions while a dog chases the beam. When the time is up they all come back by parachute."></picture></a>

Type anybody's username in the [playground](https://navesz.github.io/mootrics/) and you have 45 seconds to steal their year. The herd carries every contribution between its animals, the golden one carries the most, and the dog wants them all back. It is slower than you, so fly off when it has bitten. A full beam takes more at once and rises slower.

Play with the arrow keys and space, a mouse, or one finger, in any theme. When the time is up you get a link that dares a friend to beat your score, and a picture to go with it.

## Add it to your profile

The quickest way is the [playground](https://navesz.github.io/mootrics/): type your username, pick a look, and it hands you both pieces already filled in. By hand:

**1.** In the repository named after you (`your-username/your-username`), create `.github/workflows/mootrics.yml`:

```yaml
name: mootrics
on:
  schedule:
    - cron: "23 5 * * *"
  workflow_dispatch:
  push:
    paths: [.github/workflows/mootrics.yml]
permissions:
  contents: write
jobs:
  draw:
    runs-on: ubuntu-latest
    steps:
      - uses: Navesz/mootrics@v1
        with:
          theme: pasture
          animal: cow
```

**2.** Paste this in your README, with your username in place of every `YOU`:

```html
<a href="https://navesz.github.io/mootrics/?u=YOU">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YOU/YOU/mootrics/abduction-phone-light.svg">
    <source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/YOU/YOU/mootrics/abduction-phone-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YOU/YOU/mootrics/abduction-light.svg">
    <img src="https://raw.githubusercontent.com/YOU/YOU/mootrics/abduction-dark.svg" width="100%" alt="YOU's contribution graph as a pasture, visited by a UFO">
  </picture>
</a>
```

Whoever clicks the picture lands on your field in the playground, where they can rob it or type their own name. Used another theme? The playground writes the link for it.

It draws as soon as you commit the workflow, then once a day. The images live on a branch called `mootrics` that always holds a single commit, so your history does not fill up with "update stats".

## Themes

Click one to open it in the playground.

<p align="center">
<a href="https://navesz.github.io/mootrics/?theme=mars&amp;animal=sheep"><picture><source media="(prefers-color-scheme: light)" srcset="docs/img/theme-mars-phone-light.svg"><img src="docs/img/theme-mars-phone-dark.svg" width="410" alt="mars with sheep"></picture></a>
<a href="https://navesz.github.io/mootrics/?theme=arcade&amp;animal=pig"><picture><source media="(prefers-color-scheme: light)" srcset="docs/img/theme-arcade-phone-light.svg"><img src="docs/img/theme-arcade-phone-dark.svg" width="410" alt="arcade with pigs"></picture></a>
<a href="https://navesz.github.io/mootrics/?theme=winter&amp;animal=capybara"><picture><source media="(prefers-color-scheme: light)" srcset="docs/img/theme-winter-phone-light.svg"><img src="docs/img/theme-winter-phone-dark.svg" width="410" alt="winter with capybaras"></picture></a>
<a href="https://navesz.github.io/mootrics/?theme=pocket"><picture><source media="(prefers-color-scheme: light)" srcset="docs/img/theme-pocket-phone-light.svg"><img src="docs/img/theme-pocket-phone-dark.svg" width="410" alt="pocket with cows"></picture></a>
</p>

Any of these goes with any animal. The capybara does not mind being abducted.

### No cows, please

**`observatory`** is the quiet one, and the look mootrics grew out of. Your name, your year in numbers, and every repository as a star. The brighter the star, the more alive the repo.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/observatory-stars-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/observatory-stars-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/observatory-stars-light.svg"><img src="docs/img/observatory-stars-dark.svg" width="100%" alt="A profile banner with a name, four numbers and a glowing constellation of repositories"></picture>

```yaml
      - uses: Navesz/mootrics@v1
        with:
          theme: observatory
          panels: all
          headline: I build things that save people a spreadsheet.
```

It draws `stars` (above), `rhythm` and `herd`, so use those names in the README block instead of `abduction`. The playground writes the block for you.

<details>
<summary>See <code>rhythm</code> and <code>herd</code> in this theme</summary>

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/observatory-rhythm-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/observatory-rhythm-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/observatory-rhythm-light.svg"><img src="docs/img/observatory-rhythm-dark.svg" width="100%" alt="Weekly contributions as glowing bars with a line running over them"></picture>

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/observatory-herd-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/observatory-herd-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/observatory-herd-light.svg"><img src="docs/img/observatory-herd-dark.svg" width="100%" alt="Languages as one bar split by share"></picture>

</details>

## Three more images

Ask for them with `panels: all`, or pick with `panels: abduction, herd`.

**`herd`**: your languages, one head for every 5% of your code.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/herd-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/herd-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/herd-light.svg"><img src="docs/img/herd-dark.svg" width="100%" alt="Twenty cows, each dyed in the colour of a programming language"></picture>

**`rhythm`**: your year week by week, with the UFO parked over the best one.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/rhythm-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/rhythm-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/rhythm-light.svg"><img src="docs/img/rhythm-dark.svg" width="100%" alt="Weekly contributions as stacked blocks"></picture>

**`stars`**: your name and your repositories as a constellation. The brighter the star, the more alive the repo.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="docs/img/stars-phone-light.svg"><source media="(max-width: 600px)" srcset="docs/img/stars-phone-dark.svg"><source media="(prefers-color-scheme: light)" srcset="docs/img/stars-light.svg"><img src="docs/img/stars-dark.svg" width="100%" alt="Repositories drawn as a constellation"></picture>

## Options

Everything goes under `with:` in the workflow. All of it is optional.

| Option | Default | What it does |
|---|---|---|
| `theme` | `pasture` | `pasture`, `mars`, `arcade`, `winter`, `pocket` or `observatory` |
| `animal` | `cow` | `cow`, `sheep`, `pig` or `capybara` |
| `herd` | `7` | How many animals graze, one on each of your busiest days, 1 to 10 |
| `speed` | `1` | From `0.5` (calm) to `2` (panic) |
| `panels` | `abduction` | `abduction`, `rhythm`, `herd`, `stars`, or `all`. In the observatory: `stars`, `rhythm` or `herd`, starting from `stars` |
| `title` | your login | Name on the scoreboard. Since v1.1.0 it can be in any alphabet: a name the pixel font cannot spell is set in the reader's own font. The pixel font leaves emoji out |
| `headline` | | A sentence about you, on the `stars` image |
| `subline` | your top languages | The small line under the headline, in the `observatory`. Since v1.1.0 |
| `exclude` | | Repositories to leave out, comma separated |
| `colors` | | Your own colours over the theme: `beam=#ff00aa, barn=#224488` |
| `shading` | `even` | `even` gives each shade of green a quarter of your active days, so one huge day does not leave the rest of the field bare. `github` copies the shades on your profile |
| `user` | repository owner | Draw somebody else |
| `branch` | `mootrics` | Where the images go. The branch is replaced on every run, so give it a name nothing else uses. Since v1.1.0, if it holds anything mootrics did not draw, the run stops and leaves it alone |
| `token` | the workflow's own | Rarely needed. The default already reads public data and saves the images |

<details>
<summary>Every colour you can change</summary>

`sky` and `grass` are lists and come from the theme. These take one hex colour each:

`star` `orb` `orbShade` `cloud` `cloudShade` `hillFar` `hillNear` `soil` `fence` `barn` `barnShade` `trim` `window` `roof` `silo` `siloShade` `tree` `treeShade` `hull` `hullLight` `hullShade` `glass` `glassEdge` `alien` `beam` `light1` `light2` `ui` `uiLine` `text` `muted` `accent` `accent2`

The observatory has its own:

`star` `ui` `uiLine` `grid` `text` `muted` `faint` `accent` `accent2` `accent3`

They apply to both dark and light mode.

</details>

## Questions

**Does it count private work?** The field uses the same calendar people see on your profile. Turn on "Include private contributions on my profile" in your GitHub settings and those days get grass too. Only counts are read, never names.

**What does it cost my visitors?** One SVG of about 100 KB, around 20 KB compressed. The observatory is under 20 KB. No scripts and no fonts, and nothing loads from anywhere else. People who ask their system for less motion get a still picture.

**Can I run it without GitHub Actions?** Yes, with Node 20 or newer:

```bash
npx github:Navesz/mootrics --demo --panels all
GITHUB_TOKEN=$(gh auth token) npx github:Navesz/mootrics octocat --theme mars
```

**Can I use it from code?** The renderer is plain JavaScript with zero dependencies, and it runs in a browser too. That is how the playground works. Start at [`src/index.js`](src/index.js).

## Contributing

An animal is two small grids of letters. If you can type a duck, you can add a duck: [CONTRIBUTING.md](CONTRIBUTING.md) shows how.

If the cows made you smile, a star helps other people find them.

Apache-2.0. The pixel font, the sprites and the themes were drawn for this project.
