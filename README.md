# Uncover

**Curiosity, one tile at a time.**

Uncover is a local-first, installable progressive image-reveal activity for classrooms. Cover a picture with tiles, then reveal it piece by piece — manually, in a seeded random order, or on a timer — and let learners guess before showing the answer. It works in English (en-GB) and 简体中文 (zh-Hans).

- No accounts, no backend, no AI, no telemetry and no CDN. Pictures you add stay in your browser's own storage on your device.
- Installable as a PWA (Chromium browsers) and ships as a desktop app for Windows, macOS (Apple Silicon and Intel) and Linux.
- Built with React, TypeScript and Vite.

## Try it

- **In the browser:** <https://purysho.github.io/Uncover/>
- **On the desktop:** download an installer below, or use the one-click install buttons on the front page of Uncover.

### Download

| Windows | macOS | Linux |
| :---: | :---: | :---: |
| **[Download for Windows](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Windows-x64.exe)**<br>`.exe` · Windows 10/11, 64-bit | **[Apple Silicon](https://github.com/purysho/Uncover/releases/latest/download/Uncover-macOS-arm64.dmg)**<br>`.dmg` · M1, M2, M3, M4 and newer<br>[Intel Mac](https://github.com/purysho/Uncover/releases/latest/download/Uncover-macOS-x64.dmg) · `.dmg` | **[Download for Linux](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Linux-x64.AppImage)**<br>`.AppImage` · most distributions<br>[`.deb` package](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Linux-x64.deb) · Ubuntu / Debian |

The desktop app works offline and keeps every picture on that device. Installers are unsigned for now, so Windows SmartScreen or macOS Gatekeeper may ask you to confirm. All downloads, release notes and `SHA256SUMS.txt` checksums are on the [Releases page](https://github.com/purysho/Uncover/releases/latest).

> **Status: release candidate (v1.0.0) — no Release has been published yet.** The download links above always point at `releases/latest/download/…`, so they show “Not Found” until the **Desktop installers** workflow has published the `v1.0.0` release (pushing the tag `v1.0.0` starts it). The web app at <https://purysho.github.io/Uncover/> is already live. See [HANDOFF.md](HANDOFF.md) for exactly what has and has not been verified.

On the Uncover front page the install buttons detect the visitor's system (Windows, macOS or Linux) and highlight the matching one. On a Mac the main button picks the Apple Silicon or Intel download automatically, with the other one offered just below; Linux offers the `.deb` package alongside the AppImage.

### See it in action

Real screenshots of the app, captured from the production build:

<p align="center">
  <img src="public/screenshots/stage.jpg" width="49%" alt="Uncover stage: the red bicycle picture partly uncovered behind dark tiles, a hint underneath and the reveal controls below.">
  <img src="public/screenshots/editor.jpg" width="49%" alt="Uncover editor: a deck of three sample pictures, the bicycle picture preview and its settings.">
</p>
<p align="center">
  <img src="public/screenshots/phone.jpg" width="26%" alt="Uncover on a phone: the bicycle picture partly uncovered, the hint showing, and the reveal controls arranged for touch.">
</p>

**Stage:** one tile at a time · **Editor:** your deck, clues and reveal setup · **Phone:** tap to reveal

## First steps in the app

1. Open Uncover. The front page offers one-click installer buttons for Windows, macOS and Linux, a one-click sample (a bicycle, an apple or a fire engine) or you can add your own pictures.
2. Add JPG, PNG or WebP pictures (up to 10 MB each, 12 pictures per deck). Large pictures are resized to 1920 px on the longest side and re-encoded on your device.
3. Choose a grid (2×2 up to 6×6) and a reveal mode: manual, random with a visible seed, or timed (3–30 seconds between reveals).
4. Press **Start presenting**. Click or tap tiles, or use the keyboard.
5. Use **Answers** to show the title and picture description, and **Help** for the full shortcut list.

Everything is saved automatically on this device. Use **Export** to save a `.json` deck backup and **Import** to load one on another device.

## Keyboard shortcuts in the stage

| Key | Action |
| --- | --- |
| `Space` | Reveal the next tile (or the focused tile in manual mode) |
| `U` | Undo the last reveal |
| `R` | Reset reveals (asks first) |
| `N` / `P` | Next / previous picture |
| `H` | Show or hide the hint |
| `A` | Show or hide the answer (after the first reveal) |
| `F` | Fullscreen |
| Arrow keys | Move between covered tiles |
| `Esc` | Leave fullscreen, or return to the editor |

## Privacy

Uncover makes no network requests for its core features. Pictures, settings, progress and the chosen language are stored locally (IndexedDB for pictures, localStorage for settings). Exporting creates a file on your device; importing reads only the file you choose. The only external links are to this project's GitHub and GitHub Pages pages.

## Commands

Requires Node.js 24 and npm.

| Command | What it does |
| --- | --- |
| `npm ci` | Install the exact locked dependencies |
| `npm run dev` | Start the development server |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm run lint` | Lint with ESLint |
| `npm test` | Run the unit tests (Vitest) — includes checks that installer links match the exact release asset names |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run verify` | Typecheck, lint, test and build |
| `npm run test:e2e` | Browser acceptance tests (Playwright, Chromium) against `dist/` served at `/Uncover/` |
| `npm run render:artwork` | Re-render the sample pictures and icons from `scripts/artwork/*.svg` |
| `npm run capture:screenshots` | Re-capture the front-page gallery screenshots in `public/screenshots/` from the production build (run `npm run build` first; needs Playwright Chromium) |
| `npm run desktop` | Build and open the Electron desktop shell |
| `npm run desktop:smoke` | Build and run the desktop shell's self-check |
| `npm run desktop:dist` | Build the Linux AppImage and DEB locally |

### Browser tests

```sh
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

The Playwright config starts `scripts/serve-dist.mjs`, which serves `dist/` under `http://127.0.0.1:4300/Uncover/` to mirror GitHub Pages. The suite covers first launch, tile reveal and mask alignment, hint/answer/description disclosure, completion and undo, keyboard shortcuts, random determinism, timed mode, uploads and validation, persistence, import/export, language switching, a phone viewport, the service worker and offline reload, and fullscreen fallback.

## How the site is hosted

- `dist/` is a fully static bundle using relative URLs, so the same build works at `https://purysho.github.io/Uncover/`, at a domain root, or inside the desktop app.
- `.github/workflows/pages.yml` runs `npm run verify` and deploys `dist/` to GitHub Pages on pushes to `main`/`master`, tags and manual dispatch. In the repository settings, set **Pages → Source** to **GitHub Actions**.
- `.github/workflows/ci.yml` runs typecheck, lint, unit tests, build and the Playwright suite.
- `.github/workflows/desktop-release.yml` builds the five installers on a tag `v*`, smoke-tests the unpacked app, writes `SHA256SUMS.txt`, refuses to overwrite an existing release, and publishes a GitHub Release when the tag matches `package.json`'s version.

## Desktop app

The desktop shell (`electron/main.cjs`) loads the same `dist/` bundle from a private `uncover://app/` origin with `contextIsolation`, `sandbox` on and no preload or IPC. Permissions are denied, navigation is locked to the app origin, and external links open only for `github.com` and `purysho.github.io`. Installers are packaged with electron-builder from `electron-builder.yml`.

Builds are unsigned unless signing secrets are configured on the repository. macOS builds are ad-hoc signed so Apple Silicon Macs can launch them after approval in System Settings. The Linux DEB uses a placeholder maintainer address (`purysho@users.noreply.github.com`).

## Project layout

```
src/            React app (components, style, domain libraries in src/lib)
public/         Manifest, service worker template, icons and sample pictures
e2e/            Playwright acceptance tests and fixtures
electron/       Desktop shell
scripts/        Static server, artwork renderer, packaging hook
.github/        CI, Pages and desktop release workflows
docs/           Release notes
marketing/      Draft sharing posts (not published)
```

## Artwork and provenance

The three built-in sample pictures and all app icons are original vector illustrations authored in `scripts/artwork/` and rendered with `@resvg/resvg-js`.

The screenshots in `public/screenshots/` (`stage.jpg`, `editor.jpg`, `phone.jpg`) are real captures of the production build, taken by `scripts/capture-screenshots.mjs` with Playwright Chromium against the built-in sample pictures. Re-run `npm run capture:screenshots` after interface changes so the front-page gallery stays accurate.

## License

MIT — see [LICENSE](LICENSE).
