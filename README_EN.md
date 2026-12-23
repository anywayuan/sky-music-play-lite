<div align="center">

# SkyMusicPlay Lite

<p>
  <a href="https://github.com/anywayuan/sky-music-play-lite"><img src="https://img.shields.io/badge/Windows-0078D4?style=flat&amp;logo=windows&amp;logoColor=white" alt="Windows"></a>
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-24C8DB?style=flat&amp;logo=tauri&amp;logoColor=white" alt="Tauri"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-20232A?style=flat&amp;logo=react&amp;logoColor=61DAFB" alt="React"></a>
  <a href="https://www.rust-lang.org/"><img src="https://img.shields.io/badge/Rust-000000?style=flat&amp;logo=rust&amp;logoColor=white" alt="Rust"></a>
</p>

<p>
  <a href="https://github.com/anywayuan/sky-music-play-lite"><img src="https://img.shields.io/github/stars/anywayuan/sky-music-play-lite?style=flat&amp;label=Stars" alt="Stars"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-blue?style=flat" alt="GPL-3.0-only"></a>
  <a href="https://github.com/anywayuan/sky-music-play-lite/releases/latest"><img src="https://img.shields.io/github/v/release/anywayuan/sky-music-play-lite?style=flat&amp;label=Latest" alt="Latest"></a>
  <a href="https://github.com/anywayuan/sky-music-play-lite/releases"><img src="https://img.shields.io/github/downloads/anywayuan/sky-music-play-lite/total?style=flat&amp;label=Downloads" alt="Downloads"></a>
  <a href="https://github.com/anywayuan/sky-music-play-lite/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/anywayuan/sky-music-play-lite/ci.yml?branch=main&amp;style=flat&amp;label=CI" alt="CI"></a>
</p>

[简体中文](./README.md) | English

</div>

## 丨Introduction

SkyMusicPlay Lite is a lightweight automatic music-playing tool for **Sky: Children of the Light** on Windows.

Built with **Tauri v2 + React + TypeScript + Rust**, it provides score management, preview playback, and Windows real playback.

## 丨About This Fork

This repository is a **personal-use fork** maintained by [@anywayuan](https://github.com/anywayuan), based on [Whitewind0987/sky-music-play-lite](https://github.com/Whitewind0987/sky-music-play-lite) (the “upstream project”). It is not an official upstream release.

This fork may contain my own feature changes, fixes, or experimental adjustments, and may not yet include the latest upstream commits. Features, version numbers, and release cadence may therefore differ. The upstream author does not maintain or support this fork.

You are welcome to use either version. If you like this fork, download it from this repository; if you prefer the original upstream version, download it from the upstream repository. Please download from and report issues to the corresponding repository:

| Version | Download | Issue reporting |
| --- | --- | --- |
| **This fork (personal-use version)** | [This repository's Releases](https://github.com/anywayuan/sky-music-play-lite/releases/latest) | [This repository's Issues](https://github.com/anywayuan/sky-music-play-lite/issues) |
| **Upstream original (maintained by the original author)** | [Upstream Releases](https://github.com/Whitewind0987/sky-music-play-lite/releases/latest) | [Upstream Issues](https://github.com/Whitewind0987/sky-music-play-lite/issues) |

This fork's in-app update check, update notifications, and release notes point to this repository's Releases. Do not treat installers from the two repositories as a single update channel; back up your local scores and settings before switching sources.

## 丨Quick Start

### Download

Stable builds from this repository are published on **GitHub Releases**:

- [Download SkyMusicPlay Lite](https://github.com/anywayuan/sky-music-play-lite/releases/latest)

Two Windows installers are available:

- **Normal installer (recommended)**: smaller and suitable for most users
- **Bundled WebView2 installer**: includes the WebView2 offline installer for offline environments or systems where the normal installer cannot install WebView2

Both installers provide the same application features. They differ only in how WebView2 is installed.

### User Manual

For first-time setup or detailed usage instructions, see:

- [SkyMusicPlay Lite User Manual](https://www.kdocs.cn/l/ca0kaYgxB59Z)

The manual is currently written in Simplified Chinese.

The upstream user manual is available as a feature reference. Because this fork may change features, use this repository's README and the matching release notes when they differ.

## 丨Support the Project

This fork is free and open source under GPL-3.0-only and has no paid-exclusive features.

If this fork helps you, consider starring this repository or sharing feedback. To support the upstream author's ongoing work, visit the [upstream repository](https://github.com/Whitewind0987/sky-music-play-lite) or make a voluntary contribution through the upstream author's [Afdian page](https://afdian.com/a/WhiteWind).

Upstream sponsorship does not affect access to any features and does not provide paid-exclusive features or development priority.

## 丨Features

- **Score management**: built-in scores, local JSON / TXT import, drag-and-drop import, search, likes, playlists, pagination, and score export
- **Score formats**: SkyStudio-style scores, encrypted numeric scores, `scores-v2`, long / sustained notes, and V1 → V2 conversion
- **Playback controls**: play, pause, resume, stop, next track, seeking, playback speed, and note interval adjustment
- **Playback modes**: repeat all, repeat one, shuffle, playback queue, and Play Next
- **Offline audio preview**: built-in piano and classical guitar, custom MP3 / WAV samples, instrument switching, volume control, and mute
- **Score visualization**: keyboard and score-timeline visualization
- **Performance recording**: record manual performances in Sky and save them as local scores
- **Customization**: key mapping, playback shortcuts, Chinese / English UI, accent color, and exit confirmation
- **Other features**: Sky window auto-detection, always-on-top, runtime logs, in-app update notifications, and local data persistence and recovery

## 丨Real Playback

SkyMusicPlay Lite can convert scores into Windows keyboard input for real playback in the game.

Two playback methods are available:

- **Background playback**: sends key input to the selected target window without requiring the game window to remain in the foreground
- **Foreground playback**: sends simulated keyboard input to the current foreground window

Background playback supports automatic Sky window detection, and the target window can also be refreshed and selected manually.

Two background playback compatibility profiles are available:

- **Enhanced background playback (recommended)**
- **Chord compatibility**

If automatic detection does not find the correct Sky window, refresh and select the target window manually in Settings.

> Before using real playback, please understand and follow the rules of the related game or software.

### Administrator Permission

SkyMusicPlay Lite may request administrator permission when starting on Windows.

This helps reduce failures in features such as real playback when the application and target game window are running with different permission levels.

If Windows displays a User Account Control (UAC) prompt, confirm it to continue.

## 丨Development

Main tech stack:

- Tauri v2
- React
- TypeScript
- Rust
- Vite

Recommended development environment:

- Windows 10 / Windows 11
- Node.js 20+
- Rust stable
- npm
- Visual Studio Code

Install dependencies:

```bash
npm install
```

Start the development environment:

```bash
npm run tauri dev
```

Run frontend tests:

```bash
npm run test
```

Build the frontend:

```bash
npm run build
```

Check and test Rust:

```bash
cd src-tauri
cargo check
cargo test
cd ..
```

Build the Windows application:

```bash
npm run tauri build
```

Prepare a release (example version 0.9.5):

```bash
npm run release:prepare -- 0.9.5
npm run release:verify -- --tag v0.9.5
```

`release:prepare` synchronizes version numbers and updates installer names in the release notes; the release-notes body still needs to describe the release. `release:verify` checks the version fields and installer names, and also verifies the tag when `--tag` is provided.

## 丨Issue Reporting

Please use the feedback channel for the version you are using:

- **This fork**: submit reports through [this repository's Issues](https://github.com/anywayuan/sky-music-play-lite/issues).
- **Upstream original**: submit reports through [upstream Issues](https://github.com/Whitewind0987/sky-music-play-lite/issues).

Please do not send this fork's issues upstream or upstream-only issues to this fork.

When submitting an issue, include the application version and download source, your Windows version, the problem, steps to reproduce it, and the expected and actual results. For score, import, or real playback issues, include the score source / format and logs or screenshots when available. Remove personal information from logs and screenshots before sharing them.

## 丨Community & Contact

- **Fork maintainer**: [@anywayuan](https://github.com/anywayuan) (please use [this repository's Issues](https://github.com/anywayuan/sky-music-play-lite/issues))
- **Upstream author**: [@Whitewind0987](https://github.com/Whitewind0987)
- **Upstream QQ Group**: `632482169` (for the upstream project; please report this fork's issues in this repository's Issues)

This fork is maintained in personal time; response and fix times may vary.

## 丨License

This repository is a fork of the upstream SkyMusicPlay Lite project and retains its copyright and license notices. This repository's software code is licensed under the **GNU General Public License version 3 only (GPL-3.0-only)**, and the modifications are provided under the same license.

Copyright (C) 2026 Whitewind0987 and contributors

See [LICENSE](./LICENSE) for the complete current license and [NOTICE](./NOTICE) for historical notices and third-party resource information.

The built-in score resources under `public/builtin-scores/scores/` are carried over from upstream SkyMusicPlay Lite and are not included in this fork's GPL-3.0-only software-code grant. The upstream [NOTICE](https://github.com/Whitewind0987/sky-music-play-lite/blob/main/NOTICE) states that these resources originate from or are based on resources obtained from SkyMusicPlay-for-Windows, were used with the original author's permission, and remain subject to their respective rights holders.

The [SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows) README lists [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) as its project license and requires attribution to the original author and prohibits commercial use. If that license applies to the relevant score resources, their use or redistribution must also comply with its attribution and noncommercial terms. The applicable terms are governed by the original project's license and the original author's permission.

## 丨Acknowledgements

Thanks to [@Whitewind0987](https://github.com/Whitewind0987) for creating and maintaining the upstream project, and to all upstream contributors.

Upstream SkyMusicPlay Lite is inspired by [SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows) and other related Sky automatic music-playing tools.

The upstream project's built-in score resources and the use of the score decryption compatibility logic / format rules are included with permission from the original author of [SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows); this fork carries over the upstream notice.

The upstream built-in score resources are not covered by SkyMusicPlay Lite's GPL-3.0-only software-code license and remain subject to the rights of their respective rights holders. The current `src/lib/sheetDecrypt.ts` source is SkyMusicPlay Lite's own TypeScript compatibility implementation and is part of this project's software code.

Thanks to [@wjhhuizi](https://github.com/wjhhuizi) for submitting [PR #1](https://github.com/Whitewind0987/sky-music-play-lite/pull/1), which provided the core proposal and initial implementation for the `scores-v2` format and long-note support.

The upstream project is an independent lightweight implementation; this repository is a personal derivative fork, not an official upstream release.
