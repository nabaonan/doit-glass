# 代码约束

> 本文是 doit glass 的工程契约。写代码前先在这里找到对应规则；有冲突时以本文为准。
>
> 相关文档：[UI-SPEC.md](./UI-SPEC.md)（界面规范）· [README.md](./README.md)（项目概览）

---

## 1. 分层架构

依赖方向**严格单向**，下层不知道上层的存在：

```
views/           页面装配
  ↓
components/app/  业务组件
  ↓
stores/          状态与动作
  ↓
services/        IPC / 持久化 / 网络
  ↓
domain/          纯函数领域逻辑
  ↓
lib/ constants   通用原语
components/liquid-glass/   独立的视觉引擎层（不依赖业务）
```

**红线**：

| 规则 | 原因 |
|---|---|
| `domain/` **不得 import React、stores、services** | 领域层必须可在 Node 里单测，且无副作用 |
| `domain/` 的函数**必须是纯函数**：同样输入 → 同样输出，不改参数 | 同步合并、统计都靠它可重放 |
| `services/` **不得 import stores** | 避免状态与 IO 互相纠缠，测试难度指数上升 |
| `components/app/` **不得直接调 `invoke`** | 一律经 `services/ipc.ts`，这样浏览器预览能走 fallback |
| 视图层**不得写业务计算** | 统计口径、完成判定都放在 `domain/` |

### 目录职责

| 目录 | 放什么 | 不放什么 |
|---|---|---|
| `domain/` | `taskTree.ts`（树操作、完成重算）、`stats.ts`（统计口径）、`merge.ts`（三方合并）、`snapshot.ts`（序列化与校验）、`date.ts`、`color.ts` | 任何 UI、任何 `await`、任何全局状态 |
| `stores/` | 状态容器 + 动作（`taskActions.createTop` 这类） | 直接操作 DOM、直接读写文件 |
| `services/` | `ipc.ts`（命令封装 + 浏览器 fallback）、`persistence.ts`（防抖落盘）、`webdav.ts`、`update.ts` | 业务规则判断 |
| `components/app/` | 业务组件：`TaskRow`、`Charts`、`TopBar`、`CategoryBar` | 跨页面复用超过两层的东西 |
| `views/` | 页面级装配与布局 | 具体交互细节 |

---

## 2. 命名

| 对象 | 规则 | 示例 |
|---|---|---|
| 组件 | PascalCase | `TaskRow`、`GlassCard` |
| 函数 / 变量 | camelCase | `recalcUp`、`dailyCounts` |
| 类型 / 接口 | PascalCase | `TaskNode`、`StatsRange` |
| 常量 | SCREAMING_SNAKE | `HEAT_CARD_H`、`MAX_CELL` |
| store 实例 | `xxxStore` | `tasksStore`、`uiStore` |
| 动作集合 | `xxxActions` | `taskActions`、`uiActions` |
| 布尔量 | `is/has/can/should` 前缀 | `inMonth`、`hasTop` |
| 事件处理 | `onXxx`（props）/ `handleXxx`（内部） | `onSelect` / `handleClick` |

**文件名**：组件用 PascalCase（`TaskRow.tsx`），非组件用 camelCase（`taskTree.ts`、`store.ts`）。
组件库文件保持上游原样（`glass-card.tsx` 小写连字符），**不要重命名**。

---

## 3. TypeScript 约束

### 3.1 基础

```jsonc
// tsconfig.app.json 关键项
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true,
  "erasableSyntaxOnly": false   // 必须 false，组件库用了 TS 参数属性
}
```

- **禁止 `any`**。确实未知用 `unknown` 再收窄。
- 函数返回值**显式标注**（组件可省，`React.ReactNode` 即可）。
- 导出的公共 API 必须有类型；内部实现可依赖推断。

### 3.2 类型收窄

```ts
// ✅ 用判别联合
type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string }

// ❌ 不要用可选字段 + 布尔量拼状态
type BadState = { loading?: boolean; error?: string; data?: T }
```

### 3.3 不可变数据

状态更新**一律产生新对象**，不原地改：

```ts
// ✅
tasksStore.set((prev) => ({ ...prev, filter: 'work' }))

// ❌ 原地修改
tasksStore.get().filter = 'work'
```

例外：`domain/` 内部为性能复用的局部累加器（如 `Map` 计数），但**不得泄漏到返回值之外**。

---

## 4. 状态管理

### 4.1 极轻量 store

不用 zustand / redux。`lib/store.ts` 提供 40 行的 `createStore` + `useSyncExternalStore`：

```ts
export const uiStore = createStore<UiState>(initialUi)

// 订阅整个 state
const state = useStore(tasksStore)

// 只订阅切片（selector 必须返回稳定引用）
const range = useStoreSelector(uiStore, (s) => s.range)
```

**selector 陷阱**：`useStoreSelector` 用 `Object.is` 比较，selector 返回新建对象/数组会**无限重渲染**。
需要派生对象时用 `useMemo` 包住，或直接订阅原始值。

```ts
// ❌ 每次都是新数组 → 死循环
const items = useStoreSelector(tasksStore, (s) => s.root.filter((n) => n.done))

// ✅
const root = useStore(tasksStore).root
const items = useMemo(() => root.filter((n) => n.done), [root])
```

### 4.2 动作与状态分离

- **动作**（`taskActions.createTop`）负责业务变更 + 落盘调度
- **组件**只调动作，不直接 `store.set` 拼业务逻辑

### 4.3 落盘

所有持久化走 `services/persistence.ts` 的 `scheduleSave()`（300ms 防抖），
Rust 侧负责 `tmp + fsync + rename` 原子写与备份轮转。**不要在组件里直接写文件**。

---

## 5. 数据契约

### 5.1 快照 v2（四端唯一）

```ts
interface SnapshotV2 {
  version: 2
  revision: number
  exportedAt: number
  deviceId: string
  lastSyncAt: number | null
  categories: Category[]
  tasks: Task[]        // 扁平数组 + parentUid，不是嵌套树
}

interface Category {
  name: string
  color: string        // 大写 #RRGGBB
  sortOrder: number
  updatedAt: number
  deletedAt: number | null
}

interface Task {
  uid: string
  parentUid: string | null
  title: string
  category: string
  priority: 0 | 1 | 2 | 3 | 4
  done: boolean
  completedAt: number | null
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  depth: number
  sortOrder: number
}
```

**红线**：

| 规则 | 说明 |
|---|---|
| 字段名 **camelCase** | 四端一致，不要改 snake_case |
| `tasks` 是**扁平数组** | 通过 `parentUid` 建树，不要嵌套 |
| 颜色 **大写 `#RRGGBB`** | 经 `normalizeCategoryColor()` 归一化 |
| 时间戳统一 **毫秒** | `null` 表示未完成 / 未删除 |
| 快照对外只有 `load` / `save` 两个入口 | 别在组件里拼 DTO |

### 5.2 合并语义

- 字段级三方合并（local / remote / base）
- **墓碑删除**：`deletedAt !== null` 即视为删除；只有对方**内容相对 base 真的变了**才复活
   （分类用内容比较，不用 `updatedAt`，避免同步回写误复活）
- **冲突**：`effectiveTime` 新者胜；平局远程优先
- **陈旧远端短路**：远端 `revision` 不比本地新就直接跳过

### 5.3 自愈

`load` 和同步合并写回前，必须跑一次 `repairSnapshotTasks()` 重算父任务完成态。
**否则删掉最后一个未完成子任务时，父任务会永远卡在未完成。**

---

## 6. 完成判定与统计口径

### 6.1 完成判定

- 子任务全部完成 → 父任务**自动**完成（`recalcUp`）
- 删除子任务后**必须重算父任务**
- **墓碑子任务不算有效子任务**（`deletedAt !== null` 的要排除）

### 6.2 今日口径

```ts
分子 = todayNodes.count(n => n.done)     // 今日完成
分母 = todayNodes.size                    // 今日全部（未完成 + 今日完成）
```

- 只显示「未完成」或「今日完成」
- `completedAt` 早于今天或缺失 → **归档隐藏**（统计和月历仍可查到）
- 「今天」必须实时：`tasks.today` 是缓存值，靠 60s 定时器 + `focus` + `visibilitychange`
  调 `refreshToday()` 校正，否则跨午夜会显示昨天的数据

### 6.3 统计口径

`domain/stats.ts` 的 `completedTop()` 是**唯一入口**：只数「区间内完成、未删除、无父任务的顶级任务」。
热力图、分类占比、趋势线都走它，保证三张图口径一致。

---

## 7. 错误处理

### 7.1 结果类型

IPC 与 IO 层返回 `Result<T>`，不用抛异常：

```ts
type Result<T> = { ok: true; value: T } | { ok: false; error: AppError }

interface AppError {
  code: string       // 机器可读
  message: string    // 面向用户
}
```

### 7.2 UI 反馈

- 用户可恢复的错误 → `GlassToast`，文案说清「发生了什么 + 下一步」
- 静默失败不可接受（尤其是同步与落盘）
- **不要用 `console.error` 当错误处理**，那是调试手段不是产品行为

### 7.3 安全

- **密码永不落盘**，只存系统钥匙串，配置文件里仅留 `passwordRef`
- `SENSITIVE_KEYS = ['password','pass','token','secret','webdavPassword']` 在写盘前二次剔除
- 日志只记阶段与错误码，**不记内容**
- 外部链接走 `open_external` 命令（`open` crate 不走 shell，避免命令注入）

---

## 8. React 约束

| 规则 | 说明 |
|---|---|
| 函数组件 + hooks | 不用 class |
| 副作用放 `useEffect` | 读 DOM 尺寸用 `useLayoutEffect`（避免闪一帧） |
| 派生数据用 `useMemo` | 尤其传给子组件的数组/对象 |
| 列表 `key` 用稳定 id | 用 `uid`，**不要用数组索引** |
| 受控输入 | 输入框必须 `value` + `onChange` 成对 |
| 不卸载玻璃锚点 | 见 UI-SPEC §4.6，会残留悬浮球 |

**ResizeObserver 陷阱**：观察的容器如果被子元素撑大，会形成「变大 → 重算 → 变更大」的正反馈。
需要固定尺寸的图表容器，内部用 `absolute` 定位的子元素，切断这个链条。

---

## 9. 样式约束

- 一律 **Tailwind 类**，不写行内 `style` —— **例外**：需要计算值的（格子尺寸、网格列数）用 `style`，
  因为 Tailwind 无法表达运行时数值
- 颜色从令牌取（`text-doit-mint`、`text-[var(--app-ink)]`），**不硬编码 hex**
- 唯一可滚动容器加 `.app-scroll`（细滚动条）
- 全局 `user-select: none`，输入框由 `input, textarea` 规则单独放开

---

## 10. Rust 侧约束

- 命令必须有明确的 `Result<T, String>` 返回，错误转成 JSON 结构而非 panic
- 文件写入**必须原子**：写 tmp → fsync → rename
- 版本一致：`tauri` / `tauri-plugin-fs` / `tauri-plugin-dialog` 的 crate minor 必须与
  `package.json` 对应的 `@tauri-apps/*` **严格一致**，Cargo.toml 用 `=` 锁。
  松散 `^` 会被解析到更高 minor，`tauri build` 直接报 version mismatch 退出。
- 生产构建必须有 `custom-protocol` feature，**不要删**

---

## 11. 提交约定

Conventional Commits：

```
<type>(<scope>): <subject>

type:  feat | fix | refactor | style | docs | chore | perf | test
scope: today | stats | calendar | settings | glass | sync | tauri | docs
```

示例：

```
feat(stats): 热力图格子悬停显示当天完成数
fix(glass): 弹窗动画在旧版 WKWebView 失效
refactor(domain): 完成判定改为自愈重算
```

- subject 用中文，动词开头，不写句号
- **一次提交只做一件事**
- 不提交 `dist/`、`node_modules/`、`src-tauri/target/`（已在 `.gitignore`）
- **不要自动发版**：只有明确指令才打 tag

---

## 12. 提交前自检

```bash
npx tsc -b --noEmit    # 类型零错误
npx vite build         # 构建通过
```

逐条确认：

- [ ] 没有跨层 import（`domain` 没引 React，`services` 没引 stores）
- [ ] 没有 `any`、没有 `@ts-ignore`
- [ ] 没有原地修改 store 状态
- [ ] selector 返回稳定引用，或用 `useMemo` 包住
- [ ] 新的统计/完成逻辑在 `domain/`，有纯函数可测
- [ ] 颜色从令牌取，没有硬编码 hex
- [ ] 敏感信息没进配置文件
- [ ] 玻璃组件库目录零改动
- [ ] 浅色 / 深色都验证过

---

## 13. 明确禁止

| 禁止 | 为什么 |
|---|---|
| 修改 `components/liquid-glass/` | 上游逐字节副本，改了就无法跟着上游升级 |
| 引入 zustand / redux / jotai | 现有 40 行 store 够用，多一层依赖多一层心智负担 |
| 引入第三方图表库 | 已有 WebGL 上下文，再叠 Canvas 会翻倍内存 |
| `aspect-square` + `flex-1` 组合 | 会被父容器拉伸到 100px+（日历变形元凶） |
| 用 `xl:` 做响应式断点 | 窗口 1180px，1280 永不触发 |
| 用 `title` 属性做提示 | 延迟 1 秒、不可控样式、会被玻璃遮挡 |
| 在 `map` 里用可变变量累积 | StrictMode 双执行会错位 |
| 把密码写进 `settings.json` | 会随同步上传，安全事故 |
| 直接 `invoke()` 绕过 `services/ipc.ts` | 浏览器预览会直接崩 |
| 卸载 `ContextGlassAnchor` | 玻璃引擎持有其 canvas 监听，会导致悬浮球残留 |