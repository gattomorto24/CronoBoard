# Architecture

CronoBoard is a static web app. There is no server: the browser is the whole system.

```
src/
  app/             entry, routing, service worker registration
  components/      buttons, menus, dialogs, toasts
  design-system/   colour tokens, contrast helpers
  features/        one folder per feature: canvas, elements, text, connectors, import-export, …
  services/        autosave, tab sync, PDF.js, file import
  storage/         IndexedDB, schema validation, migrations, recovery journal
  stores/          Zustand stores
  workers/         ZIP packing for .cronoboard files
build/             Vite plugins: CSP, service worker, PDF.js assets
tests/             end-to-end and performance tests. Unit tests are in src/tests
```

## The canvas: DOM instead of Konva

The specification suggested Konva *or an equivalent engine, after checking how it handles HTML*. That check decided it.

Half of the elements are interactive HTML: rich text, checklists, tables, code, PDFs. With a bitmap canvas each of them needs a second, HTML version placed exactly on top while it is edited. The two never match perfectly, so text jumps when editing starts, and screen readers see nothing at all.

So every element is a real DOM node, and connectors and drawings are SVG. One CSS transform on `.board-world` moves the camera. What this gives:

- text looks the same before, during and after editing;
- the browser handles selection, spell check, input methods and accessibility;
- a pan changes one CSS property and does no React work.

The price is the number of nodes, which culling keeps low (see below). The stroke being drawn is the exception: it goes on a 2D canvas, where latency matters more, and becomes SVG when the pen is lifted.

## State

| Store | Holds |
| --- | --- |
| `editor` | the open board, its elements, selection, history, save status |
| `viewport` | camera position and zoom |
| `interaction` | the gesture in progress: marquee, guides, draft connector |
| `tools` | current tool and its options |
| `ui` | dialogs, panels, palette |
| `preferences` | theme, language and settings, saved in IndexedDB |

`change()` in `stores/editor.ts` is the only way to modify a board. It computes a patch, updates the state, adds an undo step and queues the save. Undo entries hold references to the previous elements, not copies of the board. Continuous actions such as typing or dragging a slider share a `mergeKey` and become a single step.

Pointer gestures are plain sessions (`features/canvas/interactions/`) with `move`, `end` and `cancel`. Escape always cancels and leaves nothing behind.

## Rendering

- **Culling.** `useVisibleIds` returns the elements within 500 px of the screen. It recalculates only when the camera leaves the area it already covered, and mounts at most 60 elements per frame.
- **Isolation.** Every `ElementView` subscribes to its own element. Moving one note re-renders one note.
- **Lazy parts.** The text editor, PDF.js, syntax highlighting, export and templates are separate chunks. The text editor is fetched right after a board opens, and what is typed before it is ready is kept and replayed.

## Storage

IndexedDB through Dexie. Elements are rows of their own, so a save writes only what changed.

- **Autosave** runs 400 ms after the last change and at most 2.5 s after the first one. The indicator says *saved* only once IndexedDB has confirmed. Failed writes stay queued and are retried.
- **Recovery.** When the page is hidden or closed with changes pending, those elements go to a small `localStorage` journal, replayed at the next start if they are newer than what is stored.
- **Versions.** One snapshot every five minutes of work and one when leaving a board, 24 per board.
- **Files** are stored once per content (SHA-256) and removed when no board, version or template uses them.
- **Tabs** announce saves on a `BroadcastChannel`. The others write their own changes first, then reload.

### Schema changes

Documents carry a `schemaVersion`. To change the shape of a board:

1. raise `SCHEMA_VERSION` in `types/model.ts`;
2. add `migrations[n]` in `storage/schema/migrations.ts`. Never edit one that has been published;
3. update `storage/schema/validate.ts`.

The same path serves stored boards, versions and imported files. A file from a newer version is refused with an explanation.

## Import and security

A `.cronoboard` file is a ZIP with `manifest.json`, one JSON file per board and the original assets. Nothing in it is trusted:

- sizes and names are checked before anything is unpacked;
- every element is rebuilt field by field from a whitelist. Numbers are clamped, unknown fields and types are dropped;
- rich text is a JSON tree, never HTML, and links must be `http`, `https`, `mailto` or `tel`;
- imported items get new identifiers, so they cannot overwrite existing ones.

The Content Security Policy added by `build/csp.ts` forbids inline scripts and any request to another origin.

## Export

`scene/` turns a board into a short list of drawing primitives. Two backends draw it: Canvas 2D for PNG, JPEG and PDF, SVG for SVG. `richLayout.ts` reproduces the browser's line breaking, so the picture matches the screen. **It must follow `styles/richtext.css`**: if you change a margin in one, change it in the other.

Canvas size is capped at 16 000 px per side and 100 megapixels. The dialog says when it lowers the resolution.

## Offline

`build/service-worker.ts` writes `sw.js` with the list of files of that exact build. The worker downloads them all on the first visit and answers from its cache afterwards. PDF.js fonts and character maps are cached when first used.

A new version waits until the user accepts it. Every open tab saves before reloading. If a cached page ever points to files that no longer exist, `public/boot.js` clears the cache and reloads once.

## Text and languages

Strings in the code are English and pass through `t()`. `src/lib/i18n/it.ts` holds the Italian version. A unit test fails when a string has no translation. To add a language, copy `it.ts`, translate it and register it in `lib/i18n/index.ts`.

## Decisions worth knowing

| Decision | Reason |
| --- | --- |
| Hash routes (`#/board/…`) | GitHub Pages has no rewrites. Every address survives a refresh |
| Relative `base` | The same build works at a root or in any sub-folder |
| Theme set by `public/boot.js` | Runs before the first paint, so there is no flash. A separate file because the CSP forbids inline scripts |
| Hand-written service worker | About a hundred lines, against a dependency that does much more than needed |
| Own PDF writer | 60 lines instead of several hundred kilobytes, for the same single-page result |
| Connectors go away with their element | A line pointing at nothing is noise. Undo brings both back |
