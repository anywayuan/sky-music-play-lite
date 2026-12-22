本次更新新增应用内手动检查更新，并将更新检查统一到本仓库的 GitHub Releases。

## 下载说明

提供两个 Windows x64 安装包：

- **正常版（推荐）**：`SkyMusicPlay-Lite_0.9.2_Windows-x64_Setup.exe`，缺少 WebView2 时会联网安装。
- **内置 WebView2 版**：`SkyMusicPlay-Lite_0.9.2_Windows-x64_WebView2-Offline_Setup.exe`，包含 WebView2 离线安装程序。

两个版本的软件功能相同，仅 WebView2 安装方式不同。可以直接覆盖安装旧版本，无需提前卸载。

## 新增与改进

- 设置 → 应用信息新增「检查更新」按钮：检查时显示加载状态，并提示已是最新版本、检查失败或发现新版本。
- 手动发现新版本时会自动打开更新详情弹窗；关闭弹窗后，应用信息区域仍会保留发现新版本的提示。
- 应用内更新检查改用本仓库公开的 GitHub Releases 作为更新源。
- 更新详情中的说明会从对应 Release 的列表中自动提取展示。

## 其他内容

- 本版本也包含 0.9.1 的界面焕新与内建曲库搜索翻页记忆修复。

## 注意事项

- 更新前建议先退出正在运行的旧版软件。
- 正常升级会保留本地曲谱和应用数据。请勿删除原安装目录中的 `imported-scores` 文件夹。
- 由于安装包尚未进行代码签名，Windows 可能显示 SmartScreen 安全提示。

## 使用手册

https://www.kdocs.cn/l/ca0kaYgxB59Z

项目许可证：GPL-3.0-only。
