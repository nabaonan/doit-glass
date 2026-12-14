<div align="center">

# doit glass

**一款完全由液态玻璃构成的桌面待办应用。**

React 19 · Tauri 2 · Tailwind CSS 4 · Liquid Glass

[![Tauri](https://img.shields.io/badge/Tauri-2.12-24C8D8?logo=tauri)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![Tailwind](https://img.shields.io/badge/Tailwind-4.3-06B6D4?logo=tailwindcss)](https://tailwindcss.com)

</div>

![今日待办](docs/images/today.jpg)

---

## 这是什么

doit glass 是 **doit** 待办家族的桌面端。功能与 doit-desktop 对齐，但界面完全基于
[liquid-glass](https://github.com/bilalgursen/liquid-glass) 组件库重写 —— 每一块面板、每一个按钮、
每一个弹窗都是实时折射背景的玻璃，而不是半透明色块。

背景是一层缓慢流动的液体金属（WebGL），玻璃才有东西可折射、可弯曲、可流动。

| 液态玻璃日历 | 完成热力图 |
|---|---|
| ![日历](docs/images/calendar.jpg) | ![统计](docs/images/stats.jpg) |
| 选中日期由玻璃游标表示，换日时玻璃滑过数字 | 悬浮查看每天完成数，行列间距严格相等 |

玻璃在浅色与深色下有两套独立的折射参数 —— 深色不是简单反色，而是让玻璃在暗背景上保持通透：

| 浅色 | 深色 |
|---|---|
| ![今日-浅色](docs/images/today.jpg) | ![今日-深色](docs/images/today-dark.jpg) |
| ![日历-浅色](docs/images/calendar.jpg) | ![日历-深色](docs/images/calendar-dark.jpg) |

<table>
<tr>
<td><img src="docs/images/context-menu.jpg" alt="右键菜单" /></td>
<td><img src="docs/images/category-dialog.jpg" alt="分类弹窗" /></td>
</tr>
<tr>
<td align="center">右键菜单：子菜单承载「设置优先级 / 移动分类」</td>
<td align="center">分类弹窗：组件库自带 GlassDialog</td>
</tr>
</table>

---

## 功能

- **今日待办**　顶级任务 + 展开子任务；进度环按「今日全部」口径统计
- **分类导航**　玻璃分段控件切换，选中态背景取该分类自己的颜色
- **优先级**　5 档（不设 / 低 / 普通 / 高 / 紧急），选择器从高到低排列
- **右键菜单**　添加子任务、编辑、设置优先级、移动到分类、删除；分类右键可编辑 / 删除
- **月历**　玻璃游标选日 + 当月完成数标记；点击某日查看当天完成清单
- **统计**　完成热力图（近一周 / 一月 / 一年）、分类占比环、完成趋势线，全部支持悬浮查看
- **多端同步**　WebDAV 双向同步，与手机 / 桌面 / 终端四端共用 v2 快照契约
- **主题**　浅色 / 深色，玻璃在两种主题下有各自的折射参数
- **自动更新**　Tauri updater，签名校验

---

## 快速开始

### 环境要求

- Node.js `^20.19.0 || >=22.12.0`
- Rust `>= 1.77.2`（仅桌面构建需要）
- 首次构建需联网拉取 npm 与 cargo 依赖

### 开发

```bash
npm install

# 只跑前端（浏览器里预览，数据落 localStorage）
npm run dev

# 跑完整桌面应用（热更新）
npm run tauri dev
```

### 构建

```bash
npm run build          # 类型检查 + 前端构建到 dist/
npm run tauri build    # 打包桌面安装包

# 快速验证：只编译 debug 二进制，不出安装包
npm run tauri build -- --debug --no-bundle
```

构建产物：

| 平台 | 路径 |
|---|---|
| macOS | `src-tauri/target/release/bundle/dmg/*.dmg`（安装包）+ `bundle/macos/*.app.tar.gz`（自动更新用） |
| Windows | `src-tauri/target/release/bundle/nsis/*-setup.exe` |
| Linux | `src-tauri/target/release/bundle/deb/*.deb`（安装包）+ `bundle/appimage/*.AppImage`（自动更新用） |

### 发版

```bash
./release.sh              # 补丁版 +0.0.1：0.1.0 → 0.1.1
./release.sh minor        # 次版本：0.1.1 → 0.2.0
./release.sh 1.0.0        # 指定版本号
./release.sh patch --dry-run   # 只打印会打的版本
```

脚本会同步 `package.json` / `package-lock.json` / `tauri.conf.json` / `Cargo.toml` / `Cargo.lock`
四处版本号 → 提交 → 打 `vX.Y.Z` tag → 推送，随后 GitHub Actions 三平台构建并发布 Release。

> 首次发版前需要在仓库 **Settings → Secrets and variables → Actions** 配置
> `TAURI_SIGNING_PRIVATE_KEY` 与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`，
> 否则 `createUpdaterArtifacts` 会因缺少私钥而构建失败。
> 私钥需与 `src-tauri/tauri.conf.json` 里内嵌的 `pubkey` 配对。

Release 里除了各平台安装包，还会附带一个 **`latest.json`** —— 这是应用内自动更新的清单，
勿删除、勿把 Release 标为 Pre-release（endpoint 指向 `releases/latest`）。

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| UI | React 19 + TypeScript 5.9 | 并发渲染，`useSyncExternalStore` 接外部 store |
| 样式 | Tailwind CSS 4 | CSS-first 配置，令牌写在 `@theme` |
| 玻璃 | liquid-glass | 自带 WebGL2 引擎，逐帧绘制折射 |
| 交互 | @ui-sdk/core + @ui-sdk/react | GlassButton / GlassTabs 的行为层 |
| 图标 | Hugeicons | `@hugeicons/core-free-icons` |
| 桌面壳 | Tauri 2 | Rust 侧负责落盘、同步、钥匙串、更新 |
| 构建 | Vite 8 | rolldown/oxc，原生 ESM |

**为什么不用第三方图表库**：玻璃引擎已经占了一个 WebGL 上下文，再叠一个 Canvas 图表库会让内存和合成层翻倍。
三张图（热力图 / 环形图 / 折线图）用 SVG 手绘，顺带能直接跟随主题色。

---

## 项目结构

```
doit-glass/
├── src/
│   ├── components/
│   │   ├── liquid-glass/      # 组件库（逐字节副本，禁止修改，见 UI-SPEC.md）
│   │   └── app/               # 业务组件：TaskRow / Charts / TopBar …
│   ├── views/                 # 四个页面：Today / Stats / Calendar / Settings
│   ├── domain/                # 纯函数领域层：taskTree / stats / merge / snapshot
│   ├── stores/                # 极轻量外部 store（tasks / settings / sync / ui）
│   ├── services/              # IPC / 持久化 / WebDAV / 更新检查
│   ├── lib/                   # store 原语、快捷键
│   ├── constants.ts           # 存储 key、默认设置
│   └── index.css              # 设计令牌 + 全局样式
├── src-tauri/                 # Rust 侧：命令、存储、同步、钥匙串
├── docs/                      # 截图与设计文档
├── scripts/                   # 构建与验证脚本
├── UI-SPEC.md                 # UI 规范（令牌、组件、布局、交互）
├── CODE-STYLE.md              # 代码约束（分层、命名、类型、禁忌）
└── AGENT.md                   # 给 AI 协作者的接手说明
```

---

## 数据与同步

数据落在系统应用数据目录，与其它三端共用同一份快照契约：

| 平台 | 路径 |
|---|---|
| macOS | `~/Library/Application Support/com.doit.glass/` |
| Windows | `%APPDATA%\com.doit.glass\` |
| Linux | `~/.local/share/com.doit.glass/` |

```
settings.json          应用设置（不含任何密码）
doit-backup.json       v2 快照：分类 + 扁平任务数组
doit-backup.json.bak.* 最近几份备份，原子写入时轮转
```

WebDAV 密码**只存系统钥匙串**（macOS Keychain / Windows 凭据管理器 / Linux Secret Service），
配置文件里只留一个 `passwordRef` 引用。

同步语义是字段级三方合并：墓碑删除、冲突取 `effectiveTime` 新者、陈旧远端短路。
完整契约见 [CODE-STYLE.md](./CODE-STYLE.md#数据契约)。

---

## 快捷键

| 按键 | 作用 |
|---|---|
| `⌘/Ctrl + N` | 回到今日页并聚焦快速添加输入框 |
| `Esc` | 关闭删除确认 / 收起行内编辑 / 取消子任务输入 |

---

## 文档

| 文档 | 内容 |
|---|---|
| [UI-SPEC.md](./UI-SPEC.md) | 设计令牌、组件用法、布局断点、交互规范、玻璃使用准则 |
| [CODE-STYLE.md](./CODE-STYLE.md) | 分层架构、命名、类型、状态管理、错误处理、提交约定 |
| [AGENT.md](./AGENT.md) | AI 协作者接手说明：环境坑、验证方法、红线 |

---

## 致谢

- 玻璃组件库来自 [liquid-glass](https://github.com/bilalgursen/liquid-glass)（MIT）
- 交互行为层基于 [UI SDK](https://www.npmjs.com/package/@ui-sdk/core)

## License

MIT