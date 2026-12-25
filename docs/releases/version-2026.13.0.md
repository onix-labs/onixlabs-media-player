# ONIXPlayer 2026.13.0

**Release Date:** December 2026
**Platform:** macOS, Windows, Linux
**Tech Stack:** Electron 45, Angular 22, TypeScript

---

## Overview

This release takes ONIXPlayer from 17 visualizations to 21, with three new ones and
several rebuilt from the ground up. It also adds a Downloads window, which saves media
from a link you paste or drop.

---

## Features

### New visualizations

- **Energy** (Nostalgia): a ring drawn by the waveform and a jagged bolt that spins
  ahead of it, in a twisting stretch. It starts in red, then turns through the colours,
  and some beats flash white.
- **Kaleido** (Nostalgia): a six-armed figure bent by the spectrum, taking a new random
  shape on every beat.
- **Dot Plane** (Bars & Waves): a tilted field of dots pushed up by the spectrum, which
  fall and bounce away into the distance.

### Rebuilt visualizations

- **Ripple**: the sound wave runs down a stack of growing rings, in colours that jump on
  the beat.
- **Onix**: the ONIXLabs orb, with a ring each for bass, middle and treble. It is now in
  the Signature group.
- **Oil Slick**: shimmering oil on dark water, welling up in its own place for each part
  of the sound. It replaces Hallucia.

### Downloads

File > Download (Cmd/Ctrl + J) opens a new Downloads window. Paste a link anywhere in it,
or drop one onto it, and it is saved to your computer. Downloads carry on if you close
the window. The folder, the format (MP4 video or MP3 audio) and the highest video quality
are in Settings > Downloads. Like Open URL, it uses yt-dlp, which can be added in
Settings > Dependencies.

---

## Changes

- Singularity is now **Psychedelic 70s**, zoomed in on its centre, and has moved to the
  Nostalgia group.
- Pulsar's white flash now fades back to black.
- The Hawking visualization has been removed.

---

## Upgrading

- If your default visualization was Singularity or Hallucia, it carries over to
  Psychedelic 70s or Oil Slick. If it was Hawking, it goes back to the standard default.

---

## Known Issues

- Windows builds are still unsigned, so SmartScreen may warn the first time.
- A few MO3 tracker modules, those with MP3- or Vorbis-compressed samples, do not
  play.
- Hardware video encoders (NVENC, AMF, Quick Sync, VA-API) are not available with the
  bundled FFmpeg on Windows and Linux; video is transcoded in software there. macOS
  keeps VideoToolbox.

---

## Development

- The feedback engine gains geometry generators, timed steps, a second layer and turning
  palettes.
- The Mac release is built on an Intel runner, and re-running a slow or failed release
  job now uploads its files.

---

## Downloads

| Platform               | File                                      |
| ---------------------- | ----------------------------------------- |
| macOS (Apple Silicon)  | ONIXPlayer-2026.13.0-arm64.dmg            |
| macOS (Intel)          | ONIXPlayer-2026.13.0.dmg                  |
| macOS (Apple Silicon)  | ONIXPlayer-2026.13.0-arm64-mac.zip        |
| macOS (Intel)          | ONIXPlayer-2026.13.0-mac.zip              |
| Windows                | ONIXPlayer-Setup-2026.13.0.exe            |
| Windows (portable)     | ONIXPlayer-2026.13.0.exe                  |
| Linux (AppImage)       | ONIXPlayer-2026.13.0.AppImage             |
| Linux (deb)            | onixlabs-media-player_2026.13.0_amd64.deb |

The source code of the bundled FFmpeg, FluidSynth and their libraries is attached to
this release as source tarballs.

---

## Links

- [GitHub Repository](https://github.com/onix-labs/onixlabs-media-player)
- [ONIXLabs Website](https://onixlabs.io)

---

**License:** MIT
