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
  <a href="https://github.com/anywayuan/sky-music-play-lite/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/anywayuan/sky-music-play-lite/ci.yml?branch=main&amp;style=flat&amp;label=CI" alt="CI"></a>
</p>

简体中文 | [English](./README_EN.md)

</div>

## 丨项目简介

SkyMusicPlay Lite 是一款面向 Windows 的轻量级《Sky 光·遇》自动弹琴工具。

项目使用 **Tauri v2 + React + TypeScript + Rust** 构建，提供曲谱管理、预览播放、Windows 真实播放等功能。

## 丨关于这个版本

本仓库是 [@anywayuan](https://github.com/anywayuan) 基于 [Whitewind0987/sky-music-play-lite](https://github.com/Whitewind0987/sky-music-play-lite)（下称“上游”）二次开发的**个人自用分支**，不是上游官方版本。

本分支可能包含我自己的功能改动、修复或实验性调整，也可能尚未同步上游的最新提交，因此两边的功能、版本号和更新节奏可能不同。上游作者不负责本分支的维护与支持。

两个版本都可以使用：喜欢这个分支，可以直接下载本仓库版本；更偏好原版，也欢迎前往上游仓库下载。请从对应仓库下载，并把问题反馈到对应仓库：

| 版本 | 下载安装 | 问题反馈 |
| --- | --- | --- |
| **本仓库版本（个人二次开发版）** | [本仓库 Releases](https://github.com/anywayuan/sky-music-play-lite/releases/latest) | [本仓库 Issues](https://github.com/anywayuan/sky-music-play-lite/issues) |
| **上游原版（原作者维护）** | [上游 Releases](https://github.com/Whitewind0987/sky-music-play-lite/releases/latest) | [上游 Issues](https://github.com/Whitewind0987/sky-music-play-lite/issues) |

本分支的 App 内更新检查、更新提醒和发布说明指向本仓库 Releases。请不要把两个仓库的安装包当作同一发布渠道的更新包混用；切换版本来源前，建议先备份本地曲谱与设置。

## 丨快速开始

### 下载

本仓库的稳定版发布在 **GitHub Releases**：

- [下载 SkyMusicPlay Lite](https://github.com/anywayuan/sky-music-play-lite/releases/latest)

提供两种 Windows 安装包：

- **正常版（推荐）**：体积较小，适合大多数用户
- **内置 WebView2 版**：包含 WebView2 离线安装程序，适合离线环境或正常版无法安装 WebView2 的情况

两个版本的软件功能相同，仅 WebView2 的安装方式不同。

### 使用手册

第一次使用或需要了解详细功能时，可以查看：

- [SkyMusicPlay Lite 使用手册](https://www.kdocs.cn/l/ca0kaYgxB59Z)

上游的用户手册可以作为功能参考。由于本分支可能调整功能，手册内容与本分支不一致时，请以本仓库 README 和对应版本的发布说明为准。

## 丨支持项目

本分支按 GPL-3.0-only 开源，不提供付费专属功能。

如果这个分支对你有帮助，欢迎 Star 本仓库或提交反馈。如果你想支持上游作者的持续维护，可以前往 [上游仓库](https://github.com/Whitewind0987/sky-music-play-lite)，或通过上游作者的 [爱发电页面](https://afdian.com/a/WhiteWind) 自愿赞助上游项目。

上游项目的赞助不会影响功能的使用，也不会提供付费专属功能或功能优先权。

## 丨主要功能

- **曲谱管理**：内置曲谱、本地 JSON / TXT 导入、拖拽导入、搜索、我喜欢、歌单、分页与曲谱导出
- **曲库多选**：支持拖动勾选、全选本页，以及批量管理歌单和收藏、移动分类与删除本地曲谱
- **曲谱格式**：支持 SkyStudio-style、加密数字曲谱和 `scores-v2`，支持长音 / 延音以及 V1 → V2 转换
- **播放控制**：播放、暂停、继续、停止、下一首、进度拖动、倍速和音符间隔调节
- **播放模式**：列表循环、单曲循环、随机播放、播放队列与下一首播放
- **离线音频试听**：内置钢琴和古典吉他，支持导入自定义 MP3 / WAV 音源、切换乐器、调节音量和静音
- **曲谱可视化**：提供琴键和曲谱时间线可视化
- **演奏录制**：可记录光遇中的手动演奏，并保存为本地曲谱
- **自定义设置**：键位映射、播放快捷键、中英文界面、强调色与退出确认
- **其他功能**：光遇窗口自动检测、窗口始终置顶、运行日志、App 内更新提醒以及本地数据持久化与恢复

## 丨真实播放

SkyMusicPlay Lite 可以将曲谱转换为 Windows 键盘输入，在游戏中进行真实播放。

目前支持两种播放方式：

- **后台播放**：向选定的目标窗口发送按键，不需要持续保持游戏窗口在前台
- **前台播放**：向当前前台窗口发送模拟键盘输入

后台播放支持自动检测光遇窗口，也可以手动刷新并选择目标窗口。

提供两个后台播放兼容方案：

- **后台播放增强（推荐）**
- **组合按键兼容**

如果自动检测没有正确找到光遇窗口，可以前往设置手动刷新并选择目标窗口。

> 使用真实播放功能前，请自行了解并遵守相关游戏或软件的规则。

### 管理员权限

SkyMusicPlay Lite 在 Windows 上启动时可能会请求管理员权限。

这是为了降低应用与目标游戏窗口权限不一致时，真实播放等功能出现失败的概率。

如果 Windows 显示用户账户控制（UAC）提示，请确认后继续。

## 丨开发

主要技术栈：

- Tauri v2
- React
- TypeScript
- Rust
- Vite

推荐开发环境：

- Windows 10 / Windows 11
- Node.js 20+
- Rust stable
- npm
- Visual Studio Code

安装依赖：

```bash
npm install
```

启动开发环境：

```bash
npm run tauri dev
```

运行前端测试：

```bash
npm run test
```

构建前端：

```bash
npm run build
```

检查并测试 Rust：

```bash
cd src-tauri
cargo check
cargo test
cd ..
```

构建 Windows 应用：

```bash
npm run tauri build
```

准备发布版本（示例版本号为 0.9.5）：

```bash
npm run release:prepare -- 0.9.5
npm run release:verify -- --tag v0.9.5
```

`release:prepare` 会同步各处的版本号并更新发布说明中的安装包文件名；发布说明正文仍需按本次改动填写。`release:verify` 会检查所有版本字段与发布包名称，传入 `--tag` 时还会校验标签是否一致。

代码分层、目录职责和二次开发落点见 [架构说明](./docs/architecture.md)。

## 丨问题反馈

请按当前使用的版本选择反馈渠道：

- **本仓库二次开发版**：请到 [本仓库 Issues](https://github.com/anywayuan/sky-music-play-lite/issues) 提交反馈。
- **上游原版**：请到 [上游 Issues](https://github.com/Whitewind0987/sky-music-play-lite/issues) 提交反馈。

请不要把本分支的问题提交给上游，也不要把上游原版的问题提交到本仓库。

提交问题时，建议写清软件版本和下载来源、Windows 版本、问题现象、复现步骤、期望结果与实际结果。涉及曲谱、导入或真实播放时，可以补充曲谱来源 / 格式以及日志或截图。分享日志和截图前，请先给个人信息打码。

## 丨交流与联系

- **本分支维护者**：[@anywayuan](https://github.com/anywayuan)（请通过 [本仓库 Issues](https://github.com/anywayuan/sky-music-play-lite/issues) 反馈）
- **上游作者**：[@Whitewind0987](https://github.com/Whitewind0987)
- **上游 QQ 群**：`632482169`（上游项目的交流群；本分支的问题请走本仓库 Issues）

本分支为个人自用维护，回复和修复时间不固定，感谢理解。

## 丨开源协议

本仓库基于上游 SkyMusicPlay Lite 进行二次开发，保留上游的版权及许可证声明。本仓库的软件代码同样采用 **GNU General Public License v3.0 only（GPL-3.0-only）**，修改部分按相同许可证提供。

Copyright (C) 2026 Whitewind0987 and contributors

完整的当前许可证见 [LICENSE](./LICENSE)，历史许可声明及第三方资源信息见 [NOTICE](./NOTICE)。

本分支的内置曲谱资源沿用上游 SkyMusicPlay Lite，未将其纳入本分支的 GPL-3.0-only 软件代码授权范围。上游 [NOTICE](https://github.com/Whitewind0987/sky-music-play-lite/blob/main/NOTICE) 说明，这些资源来自或基于 SkyMusicPlay-for-Windows 的资源，其使用经原作者许可，相关权利归各自权利人所有。

[SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows) 的原项目 README 将项目许可标注为 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)，并要求注明原作者出处、禁止商业用途。若该许可适用于相关曲谱，使用或再分发时还需遵守署名、非商业性使用等条件；具体适用以原项目许可和原作者授权范围为准。

## 丨致谢

感谢 [@Whitewind0987](https://github.com/Whitewind0987) 创建并维护上游项目，也感谢所有上游贡献者。

上游 SkyMusicPlay Lite 受到 [SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows) 以及相关 Sky 光遇自动弹琴软件的启发。

上游内置曲谱资源以及曲谱解密兼容逻辑 / 格式规则的使用经 [SkyMusicPlay-for-Windows](https://github.com/windhide/SkyMusicPlay-for-Windows) 原作者许可，本分支沿用上游的相关说明。

上游内置曲谱资源不属于 SkyMusicPlay Lite 的 GPL-3.0-only 软件代码授权范围，相关权利归各自权利人所有；当前 `src/lib/sheetDecrypt.ts` 是 SkyMusicPlay Lite 自行实现的 TypeScript 兼容实现，属于本项目的软件代码。

感谢 [@wjhhuizi](https://github.com/wjhhuizi) 提交 [PR #1](https://github.com/Whitewind0987/sky-music-play-lite/pull/1)，为 `scores-v2` 曲谱格式和长音 / 延音支持提供了核心方案与初始实现。

上游项目是独立的轻量级实现；本仓库是其个人二次开发分支，不是上游官方版本。
