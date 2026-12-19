# Handoff — Uncover v1.0.0 (release candidate)

This file records what has actually been verified and what has not. The web app is live on GitHub Pages; the desktop installers have not been released yet (no Release or tag has been published).

## Verified in this workspace

| Check | Result |
| --- | --- |
| `npm run typecheck` (`tsc --noEmit`) | Pass, no errors |
| `npm run lint` (`eslint .`) | Pass, 0 errors, 0 warnings |
| `npm test` (Vitest) | Pass, 67 tests in 8 files (includes installer-link and platform-detection tests) |
| `npm run build` | Pass; CSP meta tag injected once into `dist/index.html`; `dist/sw.js` contains the content-hash cache name and precache list |
| Worker preview | Front page: hero, **one-click installer panel** (Windows / macOS / Linux cards with "Matches this device" badge, Intel `.dmg` and `.deb` links), the new **"See it in action" gallery** with three real app screenshots (`public/screenshots/stage.jpg`, `editor.jpg`, `phone.jpg`, captured from the production build by `scripts/capture-screenshots.mjs`) and the privacy strip render on desktop and phone viewports with no console, page or layout errors and no horizontal overflow |
| Worker preview — workspace | With the sample deck open, the installer panel also renders full width below the workspace (desktop and phone, no overlap with the deck panel, no console errors) |
| Playwright, updated tests re-run locally | `first launch…` (now also checks the three gallery images load and none fail) and `deck persists…` (now also checks the installer panel and hrefs with a deck open) pass in headless Chromium against the production build |
| GitHub Pages site | Live on 19 Dec 2026: `https://purysho.github.io/Uncover/` shows the one-click installer panel and the "See it in action" gallery, and the three gallery images at `/Uncover/screenshots/{stage,editor,phone}.jpg` return HTTP 200 with the same sizes as `public/screenshots/` |
| Repository README | Rewritten in the same shape as the EduBoard / Mosaic repo pages: title, live-demo link, a **Download** section with five shields.io for-the-badge buttons (Windows x64, macOS Apple Silicon, macOS Intel, Linux AppImage, `.deb`), the social-preview hero image, a three-column **Screenshots** table of the real captures, then Status, features, quick start and installers. Checked on 19 Dec 2026: all five badge images return HTTP 200 from shields.io with the intended text, every badge link matches `DOWNLOAD_ASSETS` in `src/lib/version.ts`, and every relative image path exists. Not yet viewed rendered on GitHub |
| Lockfile | `package-lock.json` regenerated against the current `package.json` |

## Not yet verified

| Item | Status |
| --- | --- |
| Installer links actually downloading a file | **Not verified.** The links point at `https://github.com/purysho/Uncover/releases/latest/download/…`; they only download once the `v1.0.0` release with the five assets has been published by the Desktop installers workflow. |
| `npm run test:e2e` (Playwright, 13 tests) | Owner reported CI green after the upload/grid test fix. The two tests edited for the gallery/installer checks were re-run locally today (2 passed, 2.6 s); the other 11 were last confirmed green by the owner's CI run. |
| Answer panel / completion / timer / import-export in the live preview | Not individually confirmed in the preview tool; covered by the Playwright suite instead. |
| `npm run desktop`, `desktop:smoke`, `desktop:dist` | Not attempted (Electron binary and packaging tools were not installed here). |
| Release assets and download URLs | **No Release exists yet** — `https://github.com/purysho/Uncover/releases` showed "There aren't any releases here" and `releases/latest/download/Uncover-Windows-x64.exe` returned HTTP 404 on 19 Dec 2026. The installer links only resolve once the `v1.0.0` release with the five assets exists. |

## Publishing checklist for the owner

1. **Get the project onto GitHub.** Unzip the downloaded archive on your computer, open a terminal in the unzipped folder, and push it to the repository you created:

   ```sh
   git init
   git add .
   git commit -m "Uncover v1.0.0"
   git branch -M main
   git remote add origin https://github.com/purysho/Uncover.git
   git push -u origin main
   ```

   Use the same commands with your GitHub username and a personal access token (or sign in with GitHub Desktop / Git Credential Manager) when asked for credentials. The workflows accept `main` or `master`.
2. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The Pages workflow then builds, runs `npm run verify` and deploys the site.
3. Open `https://purysho.github.io/Uncover/` and confirm it loads over HTTPS, the installer buttons are visible, it can be installed as an app, and it works offline after the first visit.
4. Check who is credited in `LICENSE` (`Purysho · Oliver Mclennan`) and `package.json`, and replace the placeholder DEB maintainer email in `electron-builder.yml` if you want a different contact.
5. **Create the release so the installer buttons work:** push the tag `v1.0.0` (it must equal `package.json`'s version):

   ```sh
   git tag v1.0.0
   git push origin v1.0.0
   ```

   The **Desktop installers** workflow builds, smoke-tests and publishes the five installers plus `SHA256SUMS.txt` as a GitHub Release. It takes a while and refuses to overwrite an existing release. Until it finishes, the installer buttons return GitHub's "not found" page.
   - To show a "still being published" notice next to the buttons while the release is missing, set the repository variable `UNCOVER_DOWNLOADS_READY` to `false` and re-run the Pages workflow. It defaults to `true` (no notice).
6. On a real Windows, macOS and Linux machine, click each button on the site, install the downloaded file, launch Uncover, and confirm the desktop app opens and tiles reveal. The installers are unsigned unless signing secrets are configured on the repository.
7. Review the draft posts in `marketing/` before sharing anything.

## Notes

- The installer panel links straight to the release assets; it makes no network request of its own and is hidden inside the desktop app (where Uncover is already installed).
- The service worker only manages caches named `uncover-shell-*` within its own `/Uncover/` scope, so other sites on `purysho.github.io` are untouched.
- `wrangler.jsonc` and `freecode.jsonc` are workspace leftovers used by the preview; they are not part of the GitHub deployment.
- `electron-builder.yml` is the single source of packaging configuration.
