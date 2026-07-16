# Anime Source for macOS

一个面向 macOS Apple Silicon 的本地动画目录、公开网页来源发现、RSS 跟踪与页面链接整理工具。

> 当前只支持 **macOS Apple Silicon（arm64）**。Windows 暂不支持，Intel Mac 也尚未提供构建。

## 下载

请从仓库的 [Releases](https://github.com/CJ-209493/anime-source-macos/releases) 页面下载 `Anime-Source-macOS-arm64.zip`。解压后双击 `Anime Source.app` 即可运行，无需另外安装 Docker、Python 或 Node.js。

因为当前发布包没有 Apple Developer ID 公证签名，macOS 首次启动时可能阻止打开。请右键应用选择“打开”，并再次确认。

## 功能

- **动画目录**：通过 Bangumi API 搜索动画条目、中文名、原名与标签。
- **每日放送**：展示 Bangumi 每周动画日历。
- **全网元搜索**：在本机启动 SearXNG，聚合公开网页搜索结果。
- **RSSHub 路由**：在本机启动 RSSHub，读取用户指定的公开订阅路由。
- **网页解析**：整理公开 HTML 页面的标题、描述与链接。
- **本地优先**：SearXNG 与 RSSHub 只监听 `127.0.0.1`，随应用启动和停止。

本项目不提供绕过登录、DRM、付费墙或其他访问控制的功能。请仅处理公开页面或已经获得授权的内容。

## 原始项目与数据来源

Anime Source 是一个第三方桌面整合项目，并非下列项目或服务的官方客户端。核心能力来自：

| 来源 | 用途 | 本版本对应来源 |
|---|---|---|
| [SearXNG](https://github.com/searxng/searxng) | 本地元搜索服务 | commit `7b2199ecdf75a00981583fa2f392a785dfc4fcee` |
| [RSSHub](https://github.com/DIYgod/RSSHub) | RSS 路由与内容更新聚合 | commit `f06106e32b3d44187dcfb0ceddf1ac1279074b60` |
| [Bangumi API](https://bangumi.github.io/api/) | 动画条目与每日放送数据 | 在线 API |
| [Electron](https://github.com/electron/electron) | macOS 桌面应用运行时 | `43.1.1` |

完整第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。各上游项目保留各自的著作权和许可证。

## 从源码运行

要求：

- macOS Apple Silicon
- Node.js 24
- Python 3.13（建议 Homebrew）
- Corepack / pnpm
- Git、rsync、Xcode Command Line Tools

```bash
npm install
npm run prepare:runtime
npm start
```

`prepare:runtime` 会按上表固定的提交下载并构建 SearXNG、RSSHub，然后准备便携 Python 和生产依赖。首次执行会下载较多依赖。

## 构建便携版

```bash
npm install
npm run build:mac
```

输出位于 `dist-mac/`：

- `Anime Source.app`
- `Anime-Source-macOS-arm64.zip`
- `Anime-Source-macOS-arm64.sha256`

构建脚本会为应用添加本地 ad-hoc 签名。这能保证应用包内部结构完整，但不能替代 Apple Developer ID 签名和公证。

## 平台状态

| 平台 | 状态 |
|---|---|
| macOS Apple Silicon | 支持 |
| macOS Intel | 暂不支持 |
| Windows | 暂不支持 |
| Linux | 暂不支持 |

## 许可证

本仓库代码以 [GNU AGPL v3](LICENSE) 发布。捆绑或调用的第三方项目适用其各自许可证。重新分发应用时，请同时满足相应的源码提供与许可证告知义务。
