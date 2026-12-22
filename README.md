# Uncover

**Curiosity, one tile at a time.**  
A free, local-first classroom picture-reveal activity by [Oliver Mclennan / Purysho](https://github.com/purysho).

### ▶ [Open Uncover — live demo](https://purysho.github.io/Uncover/)

## Download

[![Download Uncover for Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Windows-x64.exe)
[![Download Uncover for macOS (Apple Silicon)](https://img.shields.io/badge/Download-macOS%20(Apple%20Silicon)-000000?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Uncover/releases/latest/download/Uncover-macOS-arm64.dmg)
[![Download Uncover for macOS (Intel)](https://img.shields.io/badge/Download-macOS%20(Intel)-555555?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Uncover/releases/latest/download/Uncover-macOS-x64.dmg)
[![Download Uncover for Linux AppImage](https://img.shields.io/badge/Download-Linux%20AppImage-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Linux-x64.AppImage)
[![Download the Uncover .deb package](https://img.shields.io/badge/Download-.deb%20package-A80030?style=for-the-badge&logo=debian&logoColor=white)](https://github.com/purysho/Uncover/releases/latest/download/Uncover-Linux-x64.deb)

Each button downloads the newest release straight from GitHub — no version numbers to track. The Windows installer is one-click. macOS and Linux builds are not code-signed yet, so the first launch shows a warning — see [Desktop installers](#desktop-installers-windows-macos-linux). Every version, with release notes and SHA-256 checksums, is on the [Releases page](https://github.com/purysho/Uncover/releases).

> **Status: release candidate (v1.0.0) — no Release has been published yet.** The buttons above always point at `releases/latest/download/…`, so GitHub shows “Not Found” until the **Desktop installers** workflow publishes the `v1.0.0` release (pushing the tag `v1.0.0` starts it). The web app at <https://purysho.github.io/Uncover/> is already live. See [HANDOFF.md](HANDOFF.md) for exactly what has and has not been verified.

Uncover covers a picture with tiles and lets you reveal it piece by piece — manually, in a seeded random order, or on a timer — so learners guess, discuss and revise before you show the answer. It works in English (en-GB) and 简体中文 (zh-Hans), installs as an app from the browser, and runs entirely on your device: no account, no backend, no AI, no telemetry and no CDN.

![Uncover — curiosity, one tile at a time](public/icons/social-preview.png)

## Screenshots

Genuine captures of the app, taken from the production build with Playwright Chromium using the built-in sample pictures.

| Stage: one tile at a time | Editor: deck, clues and reveal setup | Phone: tap to reveal |
| --- | --- | --- |
| ![Uncover stage: the red bicycle picture partly uncovered behind dark tiles, a hint underneath and the reveal controls below](public/screenshots/stage.jpg) | ![Uncover editor: a deck of three sample pictures, the bicycle picture preview and its settings](public/screenshots/editor.jpg) | ![Uncover on a phone: the bicycle picture partly uncovered, the hint showing, and the reveal controls arranged for touch](public/screenshots/phone.jpg) |

The same gallery appears on the front page of the live app, right below the one-click install buttons. After interface changes, re-capture with `npm run capture:screenshots`.

## Status

- Version: **1.0.0** (see [release notes](docs/RELEASE-NOTES-v1.0.0.md))
- Repository: <https://github.com/purysho/Uncover>
- Public web app: **live** at <https://purysho.github.io/Uncover/>, deployed by `.github/workflows/pages.yml` (GitHub Actions → Pages). On 19 Dec 2026 the live page showed the one-click installer panel and the screenshot gallery.
- This workspace passes typecheck, lint, 67 unit tests and the production build, and the updated Playwright tests for the gallery and workspace installer pass locally against the production build.
- Light and dark themes, desktop and phone layouts were checked in the preview.
- The `v1.0.0` tag and GitHub Release have **not** been created yet, and the desktop packaging commands have not been run here (see [HANDOFF.md](HANDOFF.md)).

## What Uncover does

- **Progressive reveal:** cover a picture with a 2×2 up to 6×6 grid of tiles and reveal them by hand, in a seeded random order you can replay, or on a timer (3–30 seconds between reveals, with pause, resume and stop).
- **Built for the classroom:** hints, answers and picture descriptions stay hidden until you choose to show them; fullscreen presentation, keyboard shortcuts and arrow-key tile navigation; completion detection and undo.
- **Two languages:** English (en-GB) and Simplified Chinese (zh-Hans), switchable at any time, including the built-in sample activities.
- **Your own pictures:** add JPG, PNG or WebP pictures (up to 10 MB each, 12 pictures per deck). Large pictures are resized to 1920 px on the longest side and re-encoded on the device.
- **Deck tools:** rename, duplicate, reorder and delete pictures, reshuffle the random order, and export or import a versioned `.json` backup of the whole deck.
- **Installable PWA** with an offline service worker scoped to `/Uncover/` and an in-app update banner.
- **Desktop apps** for Windows x64, macOS (Apple Silicon and Intel) and Linux x64 (AppImage and DEB) built from the same web bundle.
- **Local-first by design:** no accounts, backend, AI, telemetry or CDN. Pictures stay in the browser's own storage on the device.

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

## Quick start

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
| `npm run capture:screenshots` | Re-capture the gallery screenshots in `public/screenshots/` from the production build (run `npm run build` first; needs Playwright Chromium) |
| `npm run render:artwork` | Re-render the sample pictures, icons and social preview from `scripts/artwork/*.svg` |
| `npm run desktop` | Build and open the Electron desktop shell |
| `npm run desktop:smoke` | Build and run the desktop shell's self-check |
| `npm run desktop:dist` | Build the Linux AppImage and DEB locally |

### Browser tests

```sh
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

The Playwright config starts `scripts/serve-dist.mjs`, which serves `dist/` under `http://127.0.0.1:4300/Uncover/` to mirror GitHub Pages. The suite covers first launch, the front-page gallery and installer links, tile reveal and mask alignment, hint/answer/description disclosure, completion and undo, keyboard shortcuts, random determinism, timed mode, uploads and validation, persistence, import/export, language switching, a phone viewport, the service worker and offline reload, and fullscreen fallback.

## Install as an app

Uncover is an installable Progressive Web App. After it is served (locally with `npm run preview`, or from GitHub Pages), use your browser's **Install app** / **Add to Home Screen** option. The service worker caches only the app shell; data remains in your browser.

### Desktop installers (Windows, macOS, Linux)

The front page of Uncover has one-click **Windows**, **macOS** and **Linux** download buttons, and keeps them on the page below the workspace once you have pictures in your deck. The button matching the visitor's computer is highlighted; on a Mac the main button picks Apple Silicon or Intel automatically, with the other offered just below; on Linux the `.deb` is offered alongside the AppImage. They all point to the latest GitHub Release (`releases/latest/download/…`), which is built by `.github/workflows/desktop-release.yml` when a version tag such as `v1.0.0` is pushed (or run manually). The installers are the same local-first app in an Electron shell.

- **Windows** — `Uncover-Windows-x64.exe` (one-click installer for Windows 10/11, 64-bit, per-user, creates desktop and Start menu shortcuts). Not code-signed yet, so SmartScreen may show “Windows protected your PC” → **More info → Run anyway**.
- **macOS** — `Uncover-macOS-arm64.dmg` for Apple Silicon and `Uncover-macOS-x64.dmg` for Intel (check with Apple menu → **About This Mac**). Ad-hoc signed; on first launch, right-click the app → **Open**.
- **Linux** — `Uncover-Linux-x64.AppImage` (make it executable once with `chmod +x Uncover-Linux-x64.AppImage`, then double-click or run it; it may need FUSE 2, or run it with `--appimage-extract-and-run`). `Uncover-Linux-x64.deb` installs with your system package manager, for example `sudo apt install ./Uncover-Linux-x64.deb`.

The desktop shell (`electron/main.cjs`) loads the same `dist/` bundle from a private `uncover://app/` origin with `contextIsolation`, `sandbox` on and no preload or IPC. Permissions are denied, navigation is locked to the app origin, and external links open only for `github.com` and `purysho.github.io`. Installers are packaged with electron-builder from `electron-builder.yml`.

Builds are unsigned unless signing secrets are configured on the repository. macOS builds are ad-hoc signed so Apple Silicon Macs can launch them after approval in System Settings. The Linux DEB uses a placeholder maintainer address (`purysho@users.noreply.github.com`).

The download buttons only resolve once the first tagged Release has been published; until then they lead to a “Not Found” page on GitHub. To build locally: `npm run desktop` runs the shell and `npm run desktop:dist` packages the Linux AppImage and DEB.

## Data and privacy

Uncover makes no network requests for its core features. Pictures, settings, progress and the chosen language are stored locally (IndexedDB for pictures, with a safe in-memory fallback, and localStorage for settings). Exporting creates a file on your device; importing reads only the file you choose. Backups are JSON files containing your pictures and teacher text, so store them somewhere private. The only external links are to this project's GitHub and GitHub Pages pages.

## How the site is hosted

- `dist/` is a fully static bundle using relative URLs, so the same build works at `https://purysho.github.io/Uncover/`, at a domain root, or inside the desktop app.
- `.github/workflows/pages.yml` runs `npm run verify` and deploys `dist/` to GitHub Pages on pushes to `main`/`master`, tags and manual dispatch. In the repository settings, set **Pages → Source** to **GitHub Actions**.
- `.github/workflows/ci.yml` runs typecheck, lint, unit tests, build and the Playwright suite.
- `.github/workflows/desktop-release.yml` builds the five installers on a tag `v*`, smoke-tests the unpacked app, writes `SHA256SUMS.txt`, refuses to overwrite an existing release, and publishes a GitHub Release when the tag matches `package.json`'s version.

## Project layout

```
src/            React app (components, style, domain libraries in src/lib)
public/         Manifest, service worker template, icons, sample pictures and screenshots
e2e/            Playwright acceptance tests and fixtures
electron/       Desktop shell
scripts/        Static server, artwork renderer, screenshot capture, packaging hook
.github/        CI, Pages and desktop release workflows
docs/           Release notes
marketing/      Draft sharing posts (not published)
```

## Artwork and provenance

The three built-in sample pictures and all app icons are original vector illustrations authored in `scripts/artwork/` and rendered with `@resvg/resvg-js`.

The screenshots in `public/screenshots/` (`stage.jpg`, `editor.jpg`, `phone.jpg`) are real captures of the production build, taken by `scripts/capture-screenshots.mjs` with Playwright Chromium against the built-in sample pictures. Re-run `npm run capture:screenshots` after interface changes so the front-page gallery and the README stay accurate.

## Marketing assets

Draft sharing posts live in `marketing/posts.md`. Nothing is posted or scheduled automatically.

## License

[MIT](LICENSE) © Oliver Mclennan (Purysho)

<!-- purysho-education-collection -->
## Purysho education collection

Explore the [classroom tool catalogue](https://purysho.github.io/#tools) and [developer portfolio](https://github.com/purysho). Consult this repository's licence, release notes and limitations before deployment.
