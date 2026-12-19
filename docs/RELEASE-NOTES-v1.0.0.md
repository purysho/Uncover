# Uncover v1.0.0 — release notes (release candidate)

Curiosity, one tile at a time. Uncover is a local-first classroom activity for revealing a picture piece by piece.

## Highlights

- **Progressive reveal** with 3×3, 4×4 and 5×5 grids and four modes: manual, random (reproducible with a visible seed), and timed (3–30 seconds between reveals, with pause, resume and stop).
- **One-click installers on the front page:** clear download buttons for Windows, macOS and Linux that link straight to each installer in the latest GitHub release. The matching button for the visitor's computer is highlighted, Intel Macs get their own `.dmg` link, and Ubuntu/Debian users get a `.deb` link.
- **Built for the classroom:** hints, answers and picture descriptions stay hidden until you choose to show them; fullscreen presentation with keyboard shortcuts and arrow-key tile navigation; completion detection and undo.
- **Two languages:** English (en-GB) and Simplified Chinese (zh-Hans), switchable at any time, including built-in sample activities.
- **Local-first:** no accounts, backend, AI, telemetry or CDN. Pictures are resized to 1920 px on the longest side, re-encoded on-device and stored in IndexedDB, with a safe memory fallback.
- **Deck tools:** up to 12 pictures per deck, upload validation (JPG/PNG/WebP, 10 MB each), duplicate, delete, reorder, and a versioned `.json` export/import backup.
- **Installable PWA** with an offline service worker scoped to `/Uncover/` and an in-app update banner.
- **Desktop apps** for Windows x64, macOS (arm64 and x64) and Linux x64 (AppImage and DEB) built from the same web bundle.

## Installers

| Platform | File |
| --- | --- |
| Windows x64 | `Uncover-Windows-x64.exe` |
| macOS Apple Silicon | `Uncover-macOS-arm64.dmg` |
| macOS Intel | `Uncover-macOS-x64.dmg` |
| Linux x64 (portable) | `Uncover-Linux-x64.AppImage` |
| Linux x64 (Debian/Ubuntu) | `Uncover-Linux-x64.deb` |

Installers are unsigned unless signing secrets are configured on the repository. macOS builds are ad-hoc signed. `SHA256SUMS.txt` is published with each release.

## Browser

Visit <https://purysho.github.io/Uncover/> (once published) or install it as an app from the address bar.
