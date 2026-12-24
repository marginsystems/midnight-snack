<p align="center"><a href="https://mergestorm.ai/?utm_source=midnight-snack&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Midnight Snack</h1>

<p align="center"><b>Built by <a href="https://mergestorm.ai/?utm_source=midnight-snack&amp;utm_medium=readme&amp;utm_campaign=built-by">Mergestorm</a></b>, the software factory for AI agents.</p>

<p align="center">
  <a href="https://openwebarcade.com/games/midnight-snack"><b>Play it on Open Web Arcade</b></a> &nbsp;·&nbsp;
  <a href="#inside-the-game"><b>How it works</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/marginsystems/spider-simulator"><b>Spider Simulator</b></a>
</p>

<p align="center">
  <a href="https://github.com/marginsystems/midnight-snack/actions/workflows/build.yml"><img src="https://github.com/marginsystems/midnight-snack/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
</p>

![A giant, furry jumping spider comes down over a tiny figure in a nightcap and a fur-trimmed red cape, who holds out a burning match. Behind them lies a stack of old books: Running Away, How to Be Small, Spiders](docs/leap.jpg)

In [Spider Simulator](https://github.com/marginsystems/spider-simulator) you were the spider. Tonight you are the snack.

You are one inch tall on a kitchen table at midnight. You have one lit match, a nightcap and a red cape. The jumping spider that lives here is hungry, and it hunts in the dark. Light three candles before your match burns out.

It is a small open-source browser game made with **Three.js** and WebGL 2. A round takes about a minute.

## How to play

| | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk | `W` `A` `S` `D` | Left thumb |
| Run (your match burns faster) | `Shift` | Push the left thumb further |
| Look | Mouse | Right thumb |
| Look behind you | Hold `C` or the right mouse button. With `S` you turn round | |
| Roll | `Space` | Roll |
| Pause, sound | `Esc`, `M` | The two buttons at the top |

- Walk up to a candle to light it. Its light keeps the spider away and gives you a fresh match. By the window, one of the tall candles lights up with it.
- Spare matches lie on the table. Walk over one to strike it.
- Run away from the spider and it runs after you, over whatever is in its way. It does not pounce while it runs.
- When it raises its front legs, it is about to pounce. Roll.
- Two bites and you are breakfast.

![The whole kitchen table with all the lights on: books, cake, croissant, tea set, a painted bowl, and in the middle, very small, the spider and somebody in red](docs/kitchen.jpg)

## Inside the game

| What you see | How it works |
| --- | --- |
| A kitchen lit by the moon | [Cycles](blender/bake.py) bakes the bounced light three times: the night, each of the three candles, and the string of lights. A [fourth pass](blender/tall.py) does the same for the tall candles by the window. The game [mixes them](src/light.js) as you light things. The moon and its shadows stay live. |
| A match that lights the room | [One live point light](src/fire.js) with real shadows, a flame drawn in a shader, and a stick that chars as it burns. |
| Candles | The baked glow fades in with the flame, and [the wax](src/light.js) glows from the wick outwards, melts and mirrors it. A second live light draws [only the shadows of things that move](src/lens.js). |
| Light in the air | [Fog marched through the moon's and the match's shadow maps](src/lens.js), so beams have edges, with [drifting noise](src/mist.js) in it. |
| The room behind the flame | It is always out of focus, so [it only has to shine in the right places](src/far.js): a tree, a wreath on the door, fairy lights, a kettle under the cooker hood, a lamp between the jam jars, a second window with snow in its corners. [One short list](src/lamps.js) says how much of that light hangs in the air and falls on the table. |
| Wood | [Growth rings, pores and wear](src/light.js), worked out in millimetres. The table is walnut, and the cake stands on a board of its own. |
| Pottery | China has soft shadows and mirrors the flame. Somebody [painted the fruit bowl](src/light.js) for Christmas: fir trees, stars and hearts, each a formula instead of a picture, so a brush stroke stays sharp however close you get. |
| Things you walk right up to | Scans run out of detail when you are an inch tall. [Every surface adds the next step down](src/light.js): pores, crumbs, crackled glaze, threads. What you see from closest keeps [a sharp grey picture of its scan](tools/fine.mjs), and the books have [titles of their own](src/spines.js). |
| The spider | The [body, legs and instanced fur](src/spider.js) of Spider Simulator, three times as large. It still walks through [a kitchen of its own size](src/hunter.js): only the way back is scaled, and its clock runs slower, as it does for large animals. |
| Its hunt | It darts, freezes, watches, darts again. [It crouches, raises its front legs and leaps](src/hunter.js) at where you are going to be. Whoever runs away has it right behind them. |
| Somebody who knows they are hunted | They [keep their eyes on it](src/guard.js), bend their knees, hold the match between them and it, and look over their shoulder while they run. All of it is added to ordinary walking and running clips. |
| A face you can always see | When the spider is in front of you, [the lens swings round](src/camera.js) until both eyes are clear of your back. Your steering does not turn with it. |
| The last candle | The lens [looks for a free way](src/ending.js) round the flame, low over the table and clear of books, cake and candlesticks. [So does the spider](src/ways.js), and what it does then is worth staying for. |
| Shadows all round | A flame draws its shadows into six pictures. [Fur says how many of its strands are in each](src/hair.js), the hero is one single shape there, and only the crumbs near the flame go in. |
| Fur from afar | A strand is thinner than a pixel there, so [fewer of them are drawn, and each covers more](src/hair.js). |
| Eyes in the dark | [Two glints](src/glints.js), brightest when your match shines straight at them. As soon as the real eyes are large enough to be seen, they are gone. |
| The red cape | [Cloth in 221 points](src/cape.js), held at the shoulders, pushed out by the body, and lit through by the flame. |
| The nightcap, the collar and the hem | [Knitted rows and real strands of wool](src/nightcap.js). The tip hangs on a few links and swings behind whatever the head does. |
| Frames that hold still | [Each picture is blended with the ones before it](src/steady.js). The bones of both figures are followed, so nothing smears. |
| Fingerprints of scale | [A lens for something an inch tall](src/lens.js): shallow focus, bloom, and [crumbs, crust and spilled sugar](src/crumbs.js) underfoot. |
| Sound | [Made in the browser](src/audio.js). There are no audio files. |
| The trailer | It is the game. Open `?film` and [the shots](src/film.js) play in the same kitchen, with the same rules of motion. |

It was put together with our free [Three.js skills](https://github.com/marginsystems/threejs-game-rendering) for AI agents.

## Remix it

Tell your AI agent "remix this game, but make the spider a cat". [REMIX.md](REMIX.md) is a short guide written for it: how to run the game, which file builds what, and a cat to paste. The fun numbers, colors and texts are in one file, [src/remix.config.js](src/remix.config.js). How to put your remix on the arcade: [openwebarcade.com/games/midnight-snack/remix](https://openwebarcade.com/games/midnight-snack/remix).

## Build from source

Use Node.js 22.12 or newer. The baked light and packed models are included, so Blender is only needed to change the scene.

```sh
git clone https://github.com/marginsystems/midnight-snack.git
cd midnight-snack
npm ci
npm run dev
```

Then open `http://localhost:5231`.

`npm test` checks the rules and the files. `npm run build` writes a static site to `dist/`, and `npm run check` opens it in a real browser, plays a little and fails on any error. `node tools/film.mjs media/film.mp4` records the trailer frame by frame.

The scene can be rebuilt from its Poly Haven sources: download the models named in the [credits](public/credits.txt), run `tools/sky.py`, then `blender -b -P blender/bake.py -- 3072:36` and `blender -b -P blender/tall.py -- 3072 256`, `node tools/pack.mjs`, `node tools/pages.mjs`, `node tools/split.mjs` and `tools/lights.py`. After a change to the fruit bowl alone, [`blender/bowl.py`](blender/bowl.py) bakes only its patch of the light.

## License

The code is [MIT](LICENSE). The Mergestorm name and logo are not covered by that license. The scanned props and the sky are CC0 from [Poly Haven](https://polyhaven.com), the hero's body, clothes and movements are CC0 from [Quaternius](https://quaternius.com). Fonts have their own terms. See the [credits](public/credits.txt).
