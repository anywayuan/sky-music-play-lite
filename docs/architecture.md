# 架构说明

这份文档描述 SkyMusicPlay Lite 当前的主要分层和扩展位置，供二次开发前快速定位代码。若文档与类型、测试或实际约束冲突，以代码为准，并在修改代码时一并更新本文档。

## 阅读顺序

1. [README](../README.md)：项目定位、功能范围和开发命令
2. [App.tsx](../src/App.tsx)：组合根，连接状态控制器和主要界面
3. [useScoreLibrary.ts](../src/hooks/useScoreLibrary.ts) 和 [usePlaybackCoordinator.ts](../src/hooks/usePlaybackCoordinator.ts)：两个核心状态协调器
4. [lib.rs](../src-tauri/src/lib.rs)：所有 Tauri 命令的注册入口
5. [scores-v2-format.md](./scores-v2-format.md)：曲谱文件格式

## 分层

```text
src/main.tsx
  └─ App.tsx                         组合根：接线、页面切换、全局布局
      ├─ components/app/*Section     页面视图：只把已有控制器映射成页面
      ├─ hooks/*                     状态、生命周期和跨模块协调
      │    ├─ useScoreLibrary        曲库、歌单、导入、歌曲加载和升级
      │    ├─ usePlaybackCoordinator 曲库、队列、输出和输入之间的协调
      │    ├─ useExperimentalInput   Windows 真实播放和窗口生命周期
      │    └─ useAppPersistence      应用数据加载、清洗和保存
      ├─ lib/*                       纯逻辑、计算、校验和副作用封装
      ├─ types/*                     共享数据类型
      └─ i18n/*                      界面文案

src/lib/tauriApi.ts                 唯一的前端 Tauri 命令封装入口
  └─ src-tauri/src/lib.rs           Tauri 命令注册与 Rust 模块边界
```

### 目录职责

| 位置 | 放什么 | 不放什么 |
| --- | --- | --- |
| `src/App.tsx` | Hook 接线、跨控制器协调、顶层布局和主要弹窗组合 | 关闭流程状态机、拖拽状态、大段页面 JSX、曲库/播放规则 |
| `src/components/` | 可复用 UI 和仅负责展示、交互的组件 | 复杂播放规则、文件读写、持久化清洗 |
| `src/components/app/` | App 层的页面分区和全局弹窗视图 | 独立业务状态或 Tauri 调用 |
| `src/hooks/` | React 状态、生命周期、副作用编排 | 可以直接写成纯函数且不依赖 React 的计算 |
| `src/lib/` | 纯函数、调度、解析、校验、数据迁移、Tauri API 包装 | React Hook、DOM 组件状态 |
| `src/types/` | 跨模块共享类型 | 运行时逻辑 |
| `src-tauri/src/` | Windows 能力、文件系统、数据安全写入、Tauri 命令 | 前端展示和文案 |

### 数据流

- 曲库：`useScoreLibrary` 持有曲库状态 → 页面视图传入 `LibraryPanel` → 纯函数在 `src/lib/` 处理排序、分页、导入与升级。
- 播放：`usePlaybackCoordinator` 连接顺序、队列、试听和真实输入；三者分别落在 `usePreviewPlayback`、`usePlaybackOutput` 和 `useExperimentalInput`。
- 持久化：`useAppPersistence` 负责组装和加载 `PersistedAppData`；清洗和版本迁移在 `src/lib/appData.ts` 及其周边模块。
- Rust：前端只经 `src/lib/tauriApi.ts` 调用 `src-tauri/src/lib.rs` 注册的命令，不直接调用未注册的 Rust 函数。

## 常见改动落点

| 要改什么 | 首选位置 |
| --- | --- |
| 一个新页面或页面分支 | `src/components/app/<Name>Section.tsx`，在 `App.tsx` 增加分支 |
| 一个复杂交互状态或生命周期 | `src/hooks/` 中新建聚焦 Hook |
| 排序、分页、校验、时间线等纯逻辑 | `src/lib/`，并优先为纯函数写测试 |
| 新的应用设置字段 | `src/types/appData.ts` → `src/lib/appData.ts` 清洗/迁移 → `useAppPersistence` 组装 → 对应 Hook 应用 |
| 新 Tauri 命令 | 先查 `src/lib/tauriApi.ts` 与 `src-tauri/src/lib.rs` 两处，并检查所有 invoke 调用 |
| 新的 UI 基础组件 | `src/components/ui/`；新交互优先使用已有 Radix 包 |
| 新图标 | `lucide-react`，不新增字体图标 |

## 文件与模块预算

以下是软性约束，目标是保持职责清晰，不是用行数作为质量 KPI：

- 新增生产模块尽量不超过约 300 行；超过 500 行时，在评审中说明为什么这个文件必须同时承担这些职责。
- 每个文件优先只放一个主要组件或一个主要 Hook，辅助函数放在同目录的聚焦模块中。
- 允许的大文件：`src/i18n/uiText.ts` 这样的纯数据/翻译表、测试文件、生成资源、迁移数据集。
- 不为凑行数拆 JSX，也不把可以独立的纯函数继续留在有 React 状态的文件里。
- 拆分时保持原有的公开导出、DOM 结构、CSS 类名、ARIA、事件顺序、持久化字段和 Tauri 命令签名。

## UI 样式渐进迁移

- Tailwind 已接入可见界面：`vite.config.ts` 使用 `@tailwindcss/vite`，`src/App.tsx` 引入 `src/tailwind.css`。当前仍只导入 `theme` 和 `utilities`，不启用 Preflight。
- `src/tailwind.css` 关闭自动源码扫描，只扫描 `src/` 与 `index.html`；不要把 `public/builtin-scores/` 加入 Tailwind 扫描范围，该目录体积很大，会拖慢首次启动。
- `App.css` 仍保留未迁移组件的样式。旧样式不在 `@layer` 内，会覆盖分层后的 Tailwind 工具类；迁移某个组件时要同步移除它专属的旧规则，其他组件仍在复用的共享规则先保留。
- 全局的 `button { font: inherit }` 基础复位已放入 `@layer base`，这样按钮上的 Tailwind 字体工具类可以覆盖它；不要把它改回未分层的元素选择器。
- 当前已迁移：`src/components/QueuePanel.tsx`、`src/components/ConfirmDialog.tsx`、`src/components/AppNoticeToast.tsx`、`src/components/library/AddToPlaylistPopup.tsx`、`src/components/CreatePlaylistDialog.tsx`、`src/components/RenamePlaylistDialog.tsx`。队列的滚动条样式仍留在 `App.css`；`.queue-panel` 类名也因可视化 Hook 的选择器而保留，迁移时不要移除该语义类名。歌单选择弹窗改用了 `.library-add-dialog-header` 等新类名，避免与仍被其他弹窗使用的 `.library-collect-dialog-header` 旧样式冲突；它的 `.library-collect-list` 滚动条样式仍复用旧规则。创建和重命名歌单弹窗使用 `.playlist-editor-*` 新类名；`.library-create-playlist-dialog`、`.library-collect-dialog-header`、`.library-create-playlist-field` 旧规则仍由 `CustomInstrumentDialog` / `UpdateDialog` 使用。
- 确认弹窗的 `.confirm-dialog-actions`、`.confirm-dialog-primary`、`.confirm-dialog-secondary` 仍被其他弹窗使用，旧样式暂时保留；`ConfirmDialog` 自身已改用 `.confirm-dialog-footer`、`.confirm-dialog-cancel`、`.confirm-dialog-confirm`。
- 新组件继续使用 `src/components/ui/`、`cn.ts` 和现有 Radix / lucide 依赖；不要一次迁移整页。
- 视觉方向采用 Apple HIG 启发的克制桌面风格：`App.css` 顶部的 `--app-*` 变量管理窗口底色、表面、文本层级、分隔线、填充、圆角、浮层阴影、焦点环和动效；运行时强调色仍由 `--app-primary` 系列覆盖。
- 字体使用系统字体栈（SF Pro / Segoe UI Variable，中文回退到苹方或微软雅黑），不要打包 SF Pro 或 SF Symbols。玻璃/半透明材质只用于侧栏、底部播放器等外壳浮层，内容层保持不透明；新增材质时需保留无模糊时的可读性。
- 当前已接入该视觉体系的范围：外壳（侧栏、顶部栏、底部播放器）、曲库工具栏/表格/分页、设置、预览、录制、运行日志、队列浮层、排序与操作菜单，以及确认、提示、歌单编辑、自定义音源和 V2 升级等弹窗。`App.css` 与已迁移的 Tailwind 组件统一使用 `--app-*` tokens；目前仅实现浅色外观，深色模式尚未实现。

## 高风险区域

以下区域在修改前必须看相关测试和调用方，并做针对性验证：

- 播放调度与输出：`usePlaybackCoordinator`、`usePreviewPlayback`、`usePlaybackOutput`、`useForegroundPlayback`、`useExperimentalInput`、`playbackScheduler`
- Windows 输入：`src-tauri/src/experimental_input/`
- 曲谱导入和格式：`scoreFileImport`、`scoreParser`、`sheetDecrypt`、`v1ToV2Conversion`
- 曲库状态：`useScoreLibrary`、`appData`、`importedScoreRecovery`
- 本地文件安全写入：`app_data.rs`、`imported_scores/`、`window_state.rs`
- 任何会改变持久化结构或 UI 默认行为的改动

## 最小验证

- TypeScript/React：至少运行 `npx tsc --noEmit`，涉及逻辑时运行相关 Vitest；共享或高风险改动运行 `npm test`。
- Rust：按改动范围运行 `cargo test <module>` 或完整 `cargo test`；只有 Rust 改动才需要。
- 生产构建：发布前运行 `npm run build`；Windows 相关改动需要在 Windows 实机验证播放、窗口消息和录制。
- 纯搬移/拆分：不新增成片测试；保留现有测试并修正 import。只有出现现有测试未覆盖的具体回归风险时，才补一个聚焦用例。

## 已拆分与仍待拆分

已经完成的阶段：

- `App.tsx` 的关闭确认、拖拽和分页面视图已拆到 `src/components/app/` 与独立 Hook。
- `LibraryPanel.tsx` 的展示组件已拆到 `src/components/library/`；升级动作等纯逻辑已拆到 `src/lib/libraryUpgradePresentation.ts`。
- `BottomPlayer.tsx`、`SettingsPanel.tsx`、`AppShell.tsx` 已拆到 `src/components/player/`、`src/components/settings/`、`src/components/shell/`，原路径保留稳定导出入口。
- `appData.ts` 已拆到 `src/lib/appData/`，原文件保留显式 re-export 公共 API。
- `useScoreLibrary.ts` 已拆到 `src/hooks/scoreLibrary/`，`useExperimentalInput.ts` 已拆到 `src/hooks/experimentalInput/`，原 Hook 的对外接口不变。
- Rust 的 `imported_scores.rs` 已拆到 `src-tauri/src/imported_scores/`，`background_playback.rs` 已拆到 `src-tauri/src/experimental_input/background_playback/`。

以下文件仍是后续阶段的候选，不应在一次改动中一起重写：

- `src/components/library/LibrarySongTable.tsx`（表格行与拖选交互仍集中在一个文件）
- `src/hooks/useForegroundPlayback.ts`、`usePlaybackCoordinator.ts`、`usePlaybackShortcuts.ts`、`usePreviewPlayback.ts`
- `src/components/UpgradeScoreToV2Dialog.tsx`
- `src/hooks/useAppPersistence.ts`、`useScoreRecording.ts`
- `src/lib/tauriApi.ts`
- `src-tauri/src/window_state.rs`、`score_recording/windows.rs`、`experimental_input/manual_playback.rs`、`experimental_input/target_window_message.rs`

每个阶段先拆独立职责，再考虑抽子 Hook；涉及真实播放和窗口输入时必须在 Windows 上做回归验证。
