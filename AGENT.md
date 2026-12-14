# AGENT.md — 接手说明

> 给在这个仓库里干活的 AI 协作者（也包括三个月后的自己）。
>
> **先读这个，再读 [UI-SPEC.md](./UI-SPEC.md) 和 [CODE-STYLE.md](./CODE-STYLE.md)。**
> 那份讲「应该怎么写」，这份讲「哪些地方会炸、怎么确认没炸」。

---

## 0. 一句话背景

doit glass 是 **doit 待办家族的桌面端**，用 liquid-glass 组件库完整复刻「玻璃感」。
同一份数据还被手机端（Android）、桌面端（Tauri+Vue）、终端版（Rust/ratatui）共用 ——
**数据契约和颜色契约是四端共享的，改一处要同步四端。**

---

## 1. 环境坑（按被踩频率排序）

### 1.1 代理

本机环境有 `HTTP_PROXY=http://127.0.0.1:56111`，走它会极慢甚至超时。所有涉及网络的命令都要先摘掉：

```bash
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy
```

- npm 额外加 `--registry=https://registry.npmmirror.com`
- cargo 走 `src-tauri/.cargo/config.toml` 指向 `sparse+https://rsproxy.cn/index/`
- `scripts/build-tauri.sh` 和 `scripts/run-app.sh` 已经处理好了，优先用它们

### 1.2 构建三坑

| 坑 | 现象 | 解法 |
|---|---|---|
| Vite 8 用 rolldown/oxc | 设 `minify: 'esbuild'` 会报缺少依赖 | **不要设**，用默认压缩器 |
| `vite.config.ts` 里 `__dirname` | native config loader 不支持，直接报错 | 用 `path.dirname(fileURLToPath(import.meta.url))` |
| 中文路径 | `new URL(import.meta.url).pathname` 不解码，路径变 `%E5%AE%89...` | 同上，`fileURLToPath` 会一并解码 |

### 1.3 Tauri 版本红线

`tauri` / `tauri-plugin-fs` / `tauri-plugin-dialog` 三个 crate 的 **minor 必须与
`package.json` 里对应的 `@tauri-apps/*` 包严格一致**，否则 `tauri build` 直接：

```
Found version mismatched Tauri packages
```

所以 `Cargo.toml` 里用的是 `=` 精确锁定，**不要改成 `^`** —— cargo 会解析到更高 minor。

### 1.4 启动 App

```bash
./scripts/run-app.sh          # 后台常驻，日志写 /tmp/doit-glass-app.log
```

- 直接 `./doit-glass &` 会被 shell 退出带走
- `open -a "<path>"` 可能报 `-10826`，此时用 `nohup <binary> &`
- 确认存活：`pgrep -fl "target/debug/doit-glass"`

**注意**：后台启动任务报 `exit code 143` 是 **SIGTERM，不是崩溃** —— `run-app.sh` 用 `exec` 启动了
App 本体，任务管理器回收外层壳时发的信号打在了已被替换的进程上。用 `pgrep` 确认 App 还在即可。

### 1.5 截图

macOS 默认**没有屏幕录制权限**，`screencapture` 拿不到窗口内容。验证界面只能走 CDP：

```bash
# 启动 headless Chrome（swiftshader 软渲染，WebGL2 可用）
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --headless=new --remote-debugging-port=9361 \
  --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader \
  --no-sandbox --disable-gpu-sandbox --window-size=1180,800 about:blank
```

- 端口别用 `9360`（老脚本占用），用 `9361`
- **断言前必须 `Page.navigate` 重新加载**，否则读到上一次渲染的玻璃引擎尺寸
- `Page.navigate` 后要等 **5s** 才能交互（大量任务时更慢），等 2–3s 会拿到空 DOM
- 像素统计用 `scripts/pixcheck.py`（分区亮度 / 色彩数 / 边缘密度）

### 1.6 图片模型

环境里的图片理解模型**常不可用**。不要依赖「看一眼截图」判断对错，改用：

- CDP 取 `getBoundingClientRect()` 断言数值
- 像素统计（颜色数、饱和像素占比、按行/列边缘密度）
- 直接查磁盘上的数据文件交叉验证

---

## 2. 玻璃组件库（最高优先级红线）

`src/components/liquid-glass/` = **37 个文件 / 约 21000 行 / 1MB 的逐字节副本**。

**禁止修改这个目录下的任何文件。** 包括格式化、补注释、调参数、改 import。

- 需要不同外观 → 用 props（`material` / `tint` / `blur` / `optics`）
- 需要新行为 → 在 `components/app/` 里封装
- 上游更新时整目录替换，任何本地改动都会丢失

### 导入规则

`index.ts` **只导出 7 个**。其余必须走文件路径：

```ts
import { GlassCard, GlassTabs, GlassButton } from '@/components/liquid-glass'
import { GlassMenu } from '@/components/liquid-glass/glass-menu'      // 注意：不是 index
```

### 玻璃的前提

**玻璃需要背后有东西可折射。** 如果一块玻璃背后是纯色，它看起来就是一块灰板。
全局背景由 `GlassStage` 提供（液体金属画布 + 三个光斑）。**不要给玻璃容器设不透明背景。**

---

## 3. 四端契约（改之前先想清楚）

| 契约 | 位置（本项目） | 其他三端 |
|---|---|---|
| 分类色板 | `src/index.css` 的 `@theme` | 手机 `Color.kt` / 桌面 `tokens.ts` / 终端 `theme.rs` |
| 优先级色 | 同上 `--color-prio-*` | 同上 |
| 快照 v2 | `src/domain/snapshot.ts` | 四端共用同一份 JSON 结构 |
| 完成判定 | `src/domain/taskTree.ts` 的 `recalcUp` | 各端同名函数 |
| 统计口径 | `src/domain/stats.ts` 的 `completedTop` | 各端同口径 |

改这些地方 = **要同步改另外三端**，否则多端同步后数据会打架。

---

## 4. 验证方法（不要偷懒）

### 4.1 提交前最低要求

```bash
npx tsc -b --noEmit     # 必须 0 错误
npx vite build          # 必须通过
```

### 4.2 界面改动

1. `npm run dev` 起前端（浏览器里能直接看，数据落 localStorage）
2. 或 `./scripts/build-tauri.sh` 构建 + `./scripts/run-app.sh` 起 App
3. CDP 断言具体数值，**不要用「看起来差不多」交差**

典型断言项：

```js
// 卡片尺寸与相对位置
cards.map(c => { const b = c.getBoundingClientRect(); return [b.width, b.height, b.x, b.y] })

// 正方形色块 + 间距是否相等
const xs = [...new Set(dots.map(d => Math.round(d.getBoundingClientRect().x)))].sort((a,b)=>a-b)
const gaps = xs.slice(1).map((v, i) => v - xs[i] - cell)

// 玻璃是否真的挂上了
group.hasAttribute('data-glass-ready'), group.querySelectorAll('canvas').length
```

### 4.3 数据相关

真实数据在 `~/Library/Application Support/com.doit.glass/doit-backup.json`。
想验证图表有数据时的表现，**用 CDP 往 localStorage 注入种子数据**，不要动这个文件：

```js
localStorage.setItem('doit-glass-snapshot-v2', JSON.stringify(seedSnapshot))
```

浏览器预览走 `services/ipc.ts` 的 `browserFallback`，数据在 localStorage；
Tauri 里走 Rust 命令读磁盘。两套数据是隔离的。

---

## 5. 已踩过的坑（复现率高）

### 5.1 `xl:` 断点不触发

窗口默认 1180px，`xl` 是 1280px → **永远不触发**。左右分栏一律用 `lg:`（1024px）。
症状：写了 `xl:grid-cols-2` 但实际还是上下堆叠。

### 5.2 `aspect-square` + `flex-1` 会拉伸

父容器有剩余高度时，`aspect-square` 会让格子跟着高度走，日历格子被拉到 100px+。
**改用显式 px 网格**：`gridTemplateColumns: repeat(7, ${cell}px)` + 夹值区间。

### 5.3 ResizeObserver 正反馈

观察的容器被子元素撑大 → 读到更大尺寸 → 算出更大间距 → 变更大。
**解法**：容器内部子元素全部 `absolute` 定位，切断尺寸反传。

### 5.4 热力图间距必须相等

禁止「先定格边长，再把余量摊到单方向间距」—— 会让列间距 80px 而行间距 6px。
正确算法见 [UI-SPEC §5.4](./UI-SPEC.md#54-热力图)。

### 5.5 `linear()` 缓动

组件库弹窗动画用 `linear(0, ...)`，只有 Safari 17.2+ 认识。macOS WKWebView 版本稍旧时
**整条 transition 作废**，弹窗「啪」地出现。解法：给面板加 `.doit-pane`（已在 `index.css`）。
**覆盖时不能同时加 `animation`** —— 会抢 `scale` 属性互相打断。

### 5.6 右键菜单悬浮球残留

`ContextGlassAnchor` **不能卸载** —— 玻璃引擎持有它内部 canvas 的 window 级指针监听，
卸载后会在页面上留下一个小圆球。关闭时把它移出屏幕即可，清理逻辑挂
`GlassMenu` 的 **`onOpenChangeComplete`**（不是 `onOpenChange`）。

### 5.7 CDP 选择器

- `span[style*="grid-column"]` 匹配不到 —— React 内联样式实际序列化成 `grid-area: 1 / 5`
- 别用 `grid-area` 单独筛 —— 坐标轴标签也带它，会误算进格子
- 用 `span[style*="background:"]` 才只命中色块
- `closest('.rounded-[24px]')` 报 `SyntaxError`，方括号要转义；改用遍历 `className.includes()`

### 5.8 合成指针事件

必须 `new PointerEvent('mouseenter', { pointerId: 1 })`。用 `MouseEvent` 没有 `pointerId`
会让玻璃引擎误判为异常状态。

### 5.9 在 `map` 里用可变变量累积

```ts
// ❌ StrictMode 双执行会错位
let offset = 0
data.map(d => { const el = <circle strokeDashoffset={-offset} />; offset += len; return el })

// ✅ 先 useMemo 算好，再渲染
const segs = useMemo(() => { ... }, [data])
```

---

## 6. 工作习惯

- **不要自动发版**：只有用户明确说「发版 / 发布」才打 tag
- 一次只改一件事，改完立刻验证，别攒一堆再跑
- 文档与代码不一致时，**先改文档再改代码**（文档是契约）
- 不确定某个组件的 API 时，**去读组件库源码**，不要猜
- 交付时给出具体数值（尺寸、间距、异常数），不要说「已优化」
- **改 CI 前先在干净目录跑一次 `npm ci`**：本地 `node_modules` 能用 ≠ lock 文件完整

---

## 6.5 CI / CD

### 两个 workflow

| 文件 | 触发 | 干什么 |
|---|---|---|
| `.github/workflows/ci.yml` | push `main` / PR | `npm ci` → `tsc -b` → `build:web` → 校验 `dist/` |
| `.github/workflows/release.yml` | push `v*` tag / 手动 | 版本一致性校验 → 三平台构建 → 生成 `latest.json` → 发 Release |

**不要**在 `ci.yml` 里加 Tauri 构建：三平台 Rust 构建很贵，只在打 tag 时跑。

### registry 改写（否则 CI 装不上依赖）

`package-lock.json` 里 99 处 `resolved` 全指向 `registry.npmmirror.com`（本地开发走镜像更快），
而 GitHub runner 在境外。必须：

```bash
npm ci --registry=https://registry.npmjs.org --replace-registry-host=always
```

**为什么必须加 `=always`**：该配置**默认值是 `"npmjs"`**，语义是「只把 host 恰为
`registry.npmjs.org` 的条目改写成本地配置的 registry」。我们 lock 里全是 npmmirror，
默认值**完全不生效**。也不能用 `env:` 传这个带连字符的键，只能用 CLI 参数。

### bash 变量紧邻中文 → `unbound variable`

```bash
# ❌ UTF-8 locale 下 bash 把全角字符首字节吞进变量名
echo "非 tag 触发（$REF_NAME），跳过"

# ✅ 中文/全角标点紧邻变量时一律用花括号
echo "非 tag 触发（${REF_NAME}），跳过"
```

症状：`REF_NAME\xef\xbc: unbound variable`，且在 `LC_ALL=C` 下反而正常。
改完用脚本扫一遍：`$VAR` 后紧跟非 ASCII 字节的都算可疑。

### updater 相关的四个硬事实

1. **Tauri bundler 不生成 `latest.json`**。它只产出 `.app.tar.gz` / `.sig` / `.exe` / `.deb`。
   updater 的 `endpoint` 指向 `releases/latest/download/latest.json`，这个文件必须自己生成，
   否则自动更新**永远 404**（doit-desktop 就踩了这个，还因为 `if-no-files-found: warn` 静默通过）。
2. **环境变量名是 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`**。
   `TAURI_PRIVATE_KEY*` 是兼容别名，但 **`TAURI_KEY_PASSWORD` 不存在**
   （`strings` 查 CLI 二进制出现 0 次）。写错就只在「私钥有密码」时才炸。
3. **两个 macOS 架构的 updater 产物同名**（都叫 `doit-glass.app.tar.gz`），
   发到同一个 Release 会互相覆盖 → 其中一端必然下载到错误文件。
   发布前必须按架构重命名（`doit-glass_aarch64.app.tar.gz` / `_x64`），并在生成清单时校验唯一。
4. **`latest.json` 里每个平台的 `url` 必须真的能下载**。macOS 要传 `.app.tar.gz`，
   Linux 要传 `.AppImage`（不是 `.deb`），Windows 传 NSIS 的 `.exe`。
   `action-gh-release` 的 `files:` 里漏掉某个后缀 → 清单里 URL 指向 404。

### 发版流程

```bash
./release.sh          # 0.1.0 → 0.1.1（自动同步四处版本号 + 提交 + 打 tag + 推送）
./release.sh --dry-run
```

脚本的两个关键点：
- **没有 tag 时从 `package.json` 取基线**，否则会从 `v0.0.0` 起算把版本「退」成 0.0.1
- **同时推 main 和 tag**，只推 tag 会让远端 main 落后一个版本提交

### 需要人工配置的 Secrets

仓库 Settings → Secrets and variables → Actions：

| 名称 | 值 |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | 私钥内容（`~/.tauri/doit-desktop.key`，与内嵌 pubkey 配对） |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 私钥密码，无密码留空 |

---

## 7. 快速索引

| 想改什么 | 去哪 |
|---|---|
| 颜色 / 圆角 / 字号 | `src/index.css` 的 `@theme` 与 `:root` |
| 今日页列表 | `views/TodayView.tsx` + `components/app/TaskRow.tsx` |
| 统计图表 | `components/app/Charts.tsx`（热力图 / 环 / 折线 / 月历） |
| 分类导航 | `components/app/CategoryBar.tsx` |
| 右键菜单 | `components/app/TaskRow.tsx` + `ContextAnchor.tsx` |
| 完成判定 / 树操作 | `domain/taskTree.ts` |
| 统计口径 | `domain/stats.ts` |
| 同步合并 | `domain/merge.ts` |
| 快照序列化 | `domain/snapshot.ts` |
| IPC 命令 | `src-tauri/src/commands/*.rs` ↔ `services/ipc.ts` |
| 落盘 | `src-tauri/src/storage/` ↔ `services/persistence.ts` |

---

## 8. 当前状态

- 版本 `0.1.0`
- 功能完整度：今日 / 统计 / 月历 / 设置 四页齐全，WebDAV 同步可用，自动更新已接
- 无自动化测试（验证靠 CDP 断言 + 像素统计）
- 玻璃组件库未做任何修改，可随时跟进上游
- CI 已接入并实跑通过；release.yml 已就绪，但**尚未发过版**（无 tag），
  首次 `./release.sh` 需先配好签名 Secrets