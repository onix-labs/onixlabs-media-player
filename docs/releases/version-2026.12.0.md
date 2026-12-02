# ONIXPlayer 2026.12.0

**Release Date:** December 2026
**Platform:** macOS, Windows, Linux
**Tech Stack:** Electron 45, Angular 22, TypeScript

---

## Overview

ONIXPlayer for Mac is now signed by ONIXLABS LIMITED and notarised by Apple, so it
opens like any other app, with no warning about an unidentified developer. This
release also adds the Singularity visualization and tidies the player's layout.

---

## Features

### Signed and notarised on macOS

Every Mac download, Apple Silicon and Intel, `.dmg` and `.zip`, is signed with
ONIXLABS LIMITED's Developer ID and notarised by Apple, with the ticket stapled to the
app, so it opens even when the Mac is offline. The bundled FFmpeg, FFprobe and
FluidSynth are signed too. You no longer need to right-click → Open, or clear the
quarantine flag, the first time you open ONIXPlayer.

### Singularity visualization

A new visualization in the Signature group. It plays a split waveform with a
flowing trail, bent by waves that roll out from the centre on each kick drum, its
color drifting and jumping with the bass. It is drawn by the graphics card.

---

## Changes

- The hairlines between the media and the media bar, and between the media and the
  playlist, are gone in every theme. The playlist still tints while files are dragged
  over it.

---

## Upgrading

- **macOS:** if you opened an earlier version by clearing its quarantine flag or
  allowing it in System Settings, nothing more is needed; replace it with this one as
  usual.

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

- The release workflow signs the Mac app with the hardened runtime
  (`build/entitlements.mac.plist`) and notarises it, using the certificate and App
  Store Connect API key held as `onix-labs` organisation secrets. It fails if a secret
  is missing, and then checks every `.dmg` and `.zip`: the signature, the team
  (`66F8GTCBT9`), the hardened runtime, the bundled binaries' signatures, the stapled
  ticket and Gatekeeper's assessment.
- Local and pull request builds stay unsigned.

---

## Downloads

| Platform               | File                                      |
| ---------------------- | ----------------------------------------- |
| macOS (Apple Silicon)  | ONIXPlayer-2026.12.0-arm64.dmg            |
| macOS (Intel)          | ONIXPlayer-2026.12.0.dmg                  |
| macOS (Apple Silicon)  | ONIXPlayer-2026.12.0-arm64-mac.zip        |
| macOS (Intel)          | ONIXPlayer-2026.12.0-mac.zip              |
| Windows                | ONIXPlayer-Setup-2026.12.0.exe            |
| Windows (portable)     | ONIXPlayer-2026.12.0.exe                  |
| Linux (AppImage)       | ONIXPlayer-2026.12.0.AppImage             |
| Linux (deb)            | onixlabs-media-player_2026.12.0_amd64.deb |

The source code of the bundled FFmpeg, FluidSynth and their libraries is attached to
this release as source tarballs.

---

## Links

- [GitHub Repository](https://github.com/onix-labs/onixlabs-media-player)
- [ONIXLabs Website](https://onixlabs.io)

---

**License:** MIT
