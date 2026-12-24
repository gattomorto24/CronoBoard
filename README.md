<p align="center"><img src="public/favicon.svg" width="72" alt=""></p>
<h1 align="center">CronoBoard</h1>
<p align="center"><strong>Make space for your ideas.</strong><br>
An infinite canvas for notes, drawings and connected ideas. It runs in the browser, works offline and keeps everything on your device.</p>
<p align="center"><a href="https://cronoboard.netlify.app"><strong>Open CronoBoard</strong></a></p>

![The CronoBoard editor](docs/images/editor-light.webp)

No account, no subscription, no server. Open [cronoboard.netlify.app](https://cronoboard.netlify.app) and start.

## What it does

**A canvas with no edges.** Sticky notes, rich text, shapes, connectors that follow what they are attached to, pen and highlighter, images, PDFs, checklists, tables and code, on a board that zooms from 10% to 400%.

**A workspace, not a pile of files.** Folders, favourites, search inside every board, twelve templates, a trash you can undo, and the last 24 versions of each board.

**Built for the keyboard, and for fingers.** Every action is in the command palette (<kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>⌘</kbd> <kbd>K</kbd>). On a phone or tablet you get pinch, long press, stylus pressure and controls that are big enough.

**Yours to take away.** PNG, JPEG, SVG and PDF, plus an editable `.cronoboard` file for one board or for everything.

| Dashboard | Dark theme |
| --- | --- |
| ![Dashboard](docs/images/dashboard.webp) | ![Dark theme](docs/images/editor-dark.webp) |

## Your data

Boards live in this browser's IndexedDB. The production build ships a Content Security Policy that only allows requests to its own address, so the browser itself blocks anything else.

That also means nobody has a copy. Clearing the site's data deletes the boards, and they do not follow you to another device. **Import & Export → Download backup** saves everything in one file, and CronoBoard reminds you now and then.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type check and production build in `dist/` |
| `npm run preview` | Serves the production build at <http://localhost:4173> |
| `npm run check` | Lint, types, unit tests and build |
| `npm run test:e2e` | End-to-end tests in Chromium. Build first |
| `npm run test:perf` | Frame times with 500, 1000 and 2000 elements. Build first |

The first end-to-end run needs a browser: `npx playwright install chromium`.

## Publish it on GitHub Pages

1. In the repository open **Settings → Pages** and set **Source** to **GitHub Actions**. This is needed once.
2. Push or merge to `main`.

[`deploy.yml`](.github/workflows/deploy.yml) runs every test and publishes only if they pass. The address is `https://<user>.github.io/<repository>/`.

The build uses relative paths and hash routes, so `dist/` also works on any other static host, at a domain root or in a sub-folder, without redirects to configure.

People who already have the app open see a small notice when a new version is ready. Nothing reloads under their hands.

## How it is made

React, TypeScript, Vite, Tailwind CSS, Zustand, Dexie, TipTap and PDF.js. The canvas is DOM and SVG under one CSS transform.

- [Architecture](docs/ARCHITECTURE.md): how the pieces fit and why
- [Performance](docs/PERFORMANCE.md): measurements and method
- [Changelog](CHANGELOG.md)

## Known limits

- PDF export is one page containing an image: text in it cannot be selected. SVG keeps text as text.
- Two tabs can edit the same board. If both change the *same* element at the same moment, the last save wins.
- There is no sync between devices and no real-time collaboration.
- Browsers may delete site data when the disk is almost full. CronoBoard asks for persistent storage, but the browser has the last word. Safari is the strictest: it can clear sites that have not been opened for seven days, unless they are added to the Home Screen.

## Licence

**To be confirmed by the owner.** Until a licence is added, all rights are reserved by Crono Industries. The licences of the open source libraries are listed in the app, under **Settings → About**.
