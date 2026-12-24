# Performance

Measured, not promised. The numbers depend on the machine, so run the test on yours:

```bash
npm run build && npm run test:perf
```

## Method

`tests/perf/canvas.spec.ts` writes a board into IndexedDB (sticky notes, shapes, text and connectors in equal parts), opens the production build in Chromium at 1440 × 900 and records the time between frames while it pans, zooms, drags one element and drags all of them. At 60 Hz a frame lasts 16.7 ms.

## Results

Version 1.0.0, headless Chromium on a 4-core Linux container **without a GPU**, 24 December 2026. Milliseconds per frame, *median / 95th percentile / worst*.

| Elements | Open board | Pan | Zoom | Drag one | Select all and drag |
| --- | --- | --- | --- | --- | --- |
| 500 | 360 ms | 16.7 / 16.7 / 16.8 | 16.7 / 16.7 / 16.8 | 16.7 / 16.7 / 16.8 | 16.7 / 16.7 / 16.8 |
| 1000 | 382 ms | 16.7 / 16.7 / 16.8 | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 50.1 |
| 2000 | 407 ms | 16.7 / 16.7 / 16.8 | 16.7 / 16.8 / 33.3 | 16.7 / 16.7 / 16.8 | 16.7 / 16.8 / 150 |

*Open board* goes from the click to the first painted elements, with the app already loaded.

What these numbers do not say: a headless browser has no real screen, and the rendering is done by the CPU. They show how much work the app does per frame. They do not prove 60 fps on every device, and phones have not been measured.

## What made the difference

| Change | Before | After |
| --- | --- | --- |
| Removed `will-change: transform` from the world. With thousands of nodes the browser rebuilt its layers at every frame | 183 ms worst frame zooming with 2000 elements | 17–33 ms |
| Elements mounted at most 60 per frame | Hundreds at once when zooming out | Spread over a few frames |
| Culling with a 500 px margin | Every element in the DOM | About 200 at 50% zoom, whatever the size of the board |

## Known costs

- Selecting and grabbing 2000 elements at once takes one long frame, about 0.15 s here.
- At very low zoom on a very large board everything is visible, so everything is mounted.
- Exports of large boards at 4× take a few seconds and a lot of memory. The size cap prevents crashes.
