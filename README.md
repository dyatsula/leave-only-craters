# Leave Only Craters

A first-person psychological thriller about PTSD. Germany, November 1944: Cpl. Walter Dunn wakes in a burning German camp beside the captured Sturmtiger. His squad is dead. Their voices still talk him through it.

Level 1, the forest road, is built. The plan and our decisions are in [docs/PLAN-v2.md](docs/PLAN-v2.md); the original three-reel version is archived in `docs/archive/v1-src/`.

## Play

Play it in your browser at **https://dyatsula.github.io/leave-only-craters/** (Chrome or Edge, headphones recommended).

To play a local build instead, run `npm install` and `npm run build`, then open `dist/index.html`. It's one self-contained file.

## Controls

| Input | Action |
|---|---|
| WASD / mouse | Move / look (the mouse stays captured until Esc) |
| E | Use the thing you're looking at |
| LMB | Fire the pistol, or the mortar from the sight |
| R | Reload the pistol (slow), or start the engine from the driver's seat |
| F / G / C | Torch / flare / cigarette |
| L | Tank headlight (driver's seat) |
| Tab | Field notebook |
| Esc | Pause |

## Build

```bash
npm install
npm run build
```

`npm run dev` builds without minifying. Adding `?debug` to the URL exposes test hooks on `window.__G`.

After changing dialogue, re-render the radio lines with `npm run voices`. Lines without a recording fall back to radio babble with subtitles. This step needs a Python environment with `kokoro-onnx` and `soundfile`, plus the [Kokoro model files](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0). Point `KOKORO_PY` at that Python and `KOKORO_DIR` at the model folder. You don't need any of this just to build or play the game.

See [docs/DESIGN.md](docs/DESIGN.md) for the vision, game loop, story, systems and roadmap.
