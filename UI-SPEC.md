# UI 规范

> 本文是 doit glass 的界面契约。新增界面元素前先在这里找到对应条目；找不到就先补规范，再写代码。
>
> 相关文档：[CODE-STYLE.md](./CODE-STYLE.md)（代码约束）· [README.md](./README.md)（项目概览）

---

## 1. 设计原则

**玻璃是主体，不是装饰。** 界面里不存在「实色卡片 + 一点模糊」这种折中形态。所有容器都必须是真实的折射玻璃，
背后要有可折射的内容（渐变、光斑、文字、其它玻璃）。如果一块玻璃背后是纯色，它就不是玻璃，是色块。

**玻璃要有东西可折射。** 这是本项目最容易被破坏的前提。全局背景由 `.glass-stage` 承载：一层缓慢流动的
液体金属画布 + 三个 `.glass-orb` 光斑。**不要给玻璃容器设置不透明背景** —— 它会挡住背后的一切，
玻璃立刻失去意义。

背景网格线（原 `.glass-grid`）已被移除：它会压过液态金属的流动感，也让界面像设计稿辅助线。**不要加回来。**

**克制。** 一屏只允许一个视觉焦点。玻璃本身已经有阴影、折射、色散三层信息，再叠重色、重边框、重阴影就糊了。

**动作短。** 所有过渡 ≤ 340ms。玻璃的滑移（`GlassLens`）可以到 400ms，因为那是物理运动不是界面反馈。

---

## 2. 设计令牌

### 2.1 分类色板（四端唯一权威）

**唯一来源**：`src/index.css` 的 `@theme` 块。任何地方要用分类色，必须从这里取，不允许硬编码新色值。

| 令牌 | 值 | 名称 |
|---|---|---|
| `--color-doit-mint` | `#34C7A8` | 薄荷绿（**默认分类色**） |
| `--color-doit-sky` | `#5AA9E6` | 晴空蓝 |
| `--color-doit-sun` | `#F2A65A` | 暖阳橙 |
| `--color-doit-lav` | `#A78BFA` | 薰衣草紫 |
| `--color-doit-teal` | `#22B8CF` | 青碧 |
| `--color-doit-coral` | `#F08A8A` | 珊瑚粉 |
| `--color-doit-sprout` | `#AACB5E` | 嫩芽绿 |
| `--color-doit-mist` | `#7C96B0` | 雾霭蓝 |

用法：`text-doit-mint` / `bg-doit-sky` / `border-doit-sun`。

**这套色板与手机端、桌面端、终端版完全一致**，改色必须四端同步。用户数据里的历史颜色可能不带 `#`，
统一走 `domain/color.ts` 的 `normalizeCategoryColor()` 归一化（补 `#`、校验 6 位 hex、转大写、非法回退默认色）。

### 2.2 优先级色

| 令牌 | 值 | 级别 |
|---|---|---|
| — | 无标签 | `0` 不设 |
| `--color-prio-low` | `#4FBF9E` | `1` 低 |
| `--color-prio-normal` | `#4A86D6` | `2` 普通（**新建默认**） |
| `--color-prio-high` | `#E08A34` | `3` 高 |
| `--color-prio-urgent` | `#DE5B55` | `4` 紧急 |

**选择器顺序固定从高到低**，最后一项才是「不设」。`priority === 0` 时**不渲染任何标签**。

### 2.3 语义色（随主题切换）

| 变量 | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--app-bg-a/b/c` | `#EAF3EF` / `#DFEAF6` / `#F7EFE6` | `#0A1418` / `#101C2C` / `#1A1420` | 背景三层渐变 |
| `--app-ink` | `#14211D` | `#EAF3EF` | 主文字 |
| `--app-ink-2` | `#4F625C` | `#A8BDB6` | 次文字 |
| `--app-ink-3` | `#8B9C96` | `#6E8480` | 弱化文字 / 坐标轴 |
| `--app-panel` | `rgba(255,255,255,.55)` | `rgba(24,34,40,.5)` | 非玻璃面板底 |
| `--app-panel-border` | `rgba(255,255,255,.7)` | `rgba(255,255,255,.1)` | 面板描边 |

**文字只用 `--app-ink` / `-2` / `-3` 三档**，不要临时调 `opacity` 造第四档灰。

### 2.4 背景层次

```
.glass-stage            fixed inset-0 z-0      总容器
├── .liquid-chrome      WebGL 液体金属画布
├── .glass-orb--1/2/3   三个模糊光斑（薄荷 / 晴空 / 暖阳）
└── .glass-chrome       细噪点，压住色带
```

**`.glass-grid` 已移除**（网格线会压过液态金属的流动感，且让界面像设计稿辅助线），不要加回来。

---

## 3. 尺寸与间距

### 3.1 圆角

| 元素 | 圆角 |
|---|---|
| 卡片 / 面板 | `rounded-[24px]` |
| 弹窗 / Dialog | `rounded-[24px]` |
| 按钮 / 输入框 | `rounded-[12px]` |
| 日期格 / 色块 | `rounded-[14px]` |
| 小标签 | `rounded-[8px]` |
| 图例色点 | `rounded-[4px]` |

`GlassCard` 默认 `rounded-[28px]`，**传任意 `rounded-*` 类即可覆盖**（组件内部靠正则检测，不是 CSS 优先级）。

### 3.2 间距

栅格基准 **4px**，常用 `gap-3`（12）/ `gap-4`（16）/ `p-5`（20）/ `p-6`（24）。

卡片之间统一 `gap-3`。卡片内边距：紧凑面板 `p-5`，主内容卡 `p-6`。

### 3.3 字号

| 用途 | 类 |
|---|---|
| 页面标题 | `text-[17px] font-bold` |
| 卡片标题 | `text-[14px] font-bold` |
| 正文 | `text-[13.5px]` |
| 次要说明 | `text-[12.5px]` |
| 辅助 / 坐标轴 | `text-[11px]` ~ `text-[10.5px]` |
| 大数字 | `text-[22px] font-bold tabular-nums` |

数字一律加 `tabular-nums`，避免宽度跳动。

### 3.4 断点（重要）

| 断点 | 宽度 | 本项目 |
|---|---|---|
| `sm` | 640 | — |
| `md` | 768 | — |
| `lg` | **1024** | ✅ **左右布局用这个** |
| `xl` | 1280 | ❌ 窗口默认 1180，**永远不触发** |

**默认窗口 1180×780，`minWidth` 860。** 所有左右分栏必须用 `lg:`，用 `xl:` 在默认窗口下完全不生效 ——
这是踩过的坑，表现为「代码明明写了 grid-cols-2，实际还是上下堆叠」。

---

## 4. 组件使用规范

### 4.1 铁律：不要修改组件库

`src/components/liquid-glass/` 是 37 个文件、约 21000 行的**逐字节副本**，来自上游
[liquid-glass](https://github.com/bilalgursen/liquid-glass)（MIT）。

- **禁止修改该目录下任何文件**，包括格式化、改注释、调参数
- 需要不同外观时，通过 props（`material` / `tint` / `blur` / `optics`）或外层 className 实现
- 需要新行为时，在 `components/app/` 里封装，不要侵入组件库

### 4.2 导入路径

`index.ts` **只导出 7 个组件**。其余组件必须从各自文件导入：

```ts
// ✅ 从 index 导入
import { GlassCard, GlassTabs, GlassButton } from '@/components/liquid-glass'

// ✅ 未从 index 导出的，走文件路径
import { GlassMenu, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { GlassToast } from '@/components/liquid-glass/glass-toast'
import { GlassLens } from '@/components/liquid-glass/glass-lens'   // 实际从 index 也可
```

index 导出的 7 个：`GlassButton`、`GlassActionButton`、`GlassTabs`、`GlassBadge`、
`GlassSlideToConfirm`、`GlassCard`、`GlassButtonGroup`。

### 4.3 卡片

```tsx
<GlassCard live material="clear" tint={0.34} blur={16} className="rounded-[24px] p-5">
  {children}
</GlassCard>
```

| prop | 取值 | 何时用 |
|---|---|---|
| `material` | `'clear'` \| `'tinted'` | 默认 `clear`（折射背景）；`tinted` 取卡片自身背景色 |
| `tint` | `0..1` | 透明玻璃的白度覆盖。本项目统一 **0.34**（比默认 0.85 通透很多） |
| `blur` | px | 磨砂强度。本项目统一 **16** |
| `live` | boolean | **背景有动画时必须开**，否则背后内容移动时卡片不重绘 |

### 4.4 标签页 / 分段控件

```tsx
<GlassTabs<StatsRange>
  aria-label="统计区间"
  value={range}
  onValueChange={setRange}
  options={[{ value: 'week', label: '近一周' }, ...]}
  size="md"
/>
```

- 每个选项渲染成 `role="radio"`（不是 `button`）
- **`highlightClassName` 的背景色 = 选中时透镜的颜色**。要动态取分类色时，通过容器 CSS 变量传递：

```tsx
<div style={{ '--cat': color } as React.CSSProperties}>
  <GlassTabs highlightClassName="bg-[var(--cat)]" ... />
</div>
```

### 4.5 自定义游标（GlassLens）

当需要「玻璃从一个格子滑到另一个格子」的效果（日历选日、自定义 tab），用 `GlassLens` 组装：

```tsx
<div role="radiogroup" data-glass-host className="relative isolate grid select-none">
  <GlassLens value={selected} orientation="horizontal" />  {/* 必须是首个子元素 */}
  {items.map((it) => (
    <button key={it.id} role="radio" aria-checked={it.id === selected}>
      {it.id === selected && (
        <span data-glass-highlight className="absolute inset-0 rounded-[14px] bg-doit-mint" />
      )}
      {it.label}
    </button>
  ))}
</div>
```

契约要点：

| 要求 | 原因 |
|---|---|
| 容器必须有 `role="radiogroup"` + `data-glass-host` | 引擎靠这两个定位宿主 |
| `<GlassLens>` 必须是**第一个子元素** | 引擎按 DOM 顺序挂载画布 |
| 每个选项 `role="radio"` + `aria-checked` | 引擎读 `aria-checked` 判断游标应该停在哪 |
| 选中项内含 `data-glass-highlight` | 提供游标的形状与颜色（`rounded-*` 决定形状，`bg-*` 决定颜色） |
| 被移动中的游标要隐藏 highlight | 加 `[[data-glass-moving]_&]:opacity-0` |

**尺寸必须用显式 px 网格**：

```tsx
style={{ gridTemplateColumns: `repeat(7, ${cell}px)`, gridAutoRows: `${cell}px` }}
```

**不要用 `aspect-square` + 父容器 `flex-1`** —— 格子会被拉伸到 100px+，是日历变形的元凶。

### 4.6 菜单与子菜单

```tsx
<GlassMenu>
  <GlassMenuTrigger asChild>{...}</GlassMenuTrigger>
  <GlassMenuContent>
    <GlassMenuItem onSelect={...}>添加子任务</GlassMenuItem>
    <GlassMenuSub>
      <GlassMenuSubTrigger>设置优先级</GlassMenuSubTrigger>
      <GlassMenuSubContent>
        {/* RadioGroup 可直接放进来 */}
      </GlassMenuSubContent>
    </GlassMenuSub>
  </GlassMenuContent>
</GlassMenu>
```

**右键菜单的锚点组件（`ContextGlassAnchor`）由状态驱动、首次右键后常驻**：关闭时移出屏幕而**不能卸载** ——
玻璃引擎持有它内部 canvas 的 window 级指针监听，卸载会导致悬浮球残留在页面上（本项目踩过）。
清理逻辑挂在 `GlassMenu` 的 **`onOpenChangeComplete`**（不是 `onOpenChange`）。

### 4.7 弹窗

用组件库 `GlassDialog`，并给内容面板加 `.doit-pane`：

```tsx
<GlassDialogContent className="doit-pane">...</GlassDialogContent>
```

原因：组件库的出入场动画用 `transition: ... linear(0, ...)`，`linear()` 缓动只有 Safari 17.2+ 支持。
macOS 的 WKWebView 版本略旧时**整条 transition 声明会作废**，弹窗会「啪」地直接出现。
`.doit-pane` 用 cubic-bezier 覆盖掉它。

**覆盖时不能同时加 `animation`** —— 会和 `transition` 抢同一批属性（`scale`），互相打断。

### 4.8 图标

```tsx
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon } from '@hugeicons/core-free-icons'

<HugeiconsIcon icon={Add01Icon} size={16} strokeWidth={1.8} />
```

图标类型是 `IconSvgElement`，**不是组件**，不能写 `<Add01Icon />`。

---

## 5. 布局规范

### 5.1 应用骨架

```
App
├── GlassStage            固定背景层，z-0
└── 内容层（relative z-10）
    ├── TopBar            标题 + 导航 + 同步状态 + 主题
    ├── CategoryBar       （仅今日页）分类玻璃分段控件
    └── View              四个页面之一
```

内容层高度用 `h-full` + `flex flex-col`，唯一可滚动区域加 `.app-scroll`。

### 5.2 统计页

```tsx
<div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
  <Panel title="完成热力图" style={{ height: 320 }}>...</Panel>
  <Panel title="分类占比" style={{ height: 320 }}>...</Panel>
</div>
<Panel title="完成趋势">...</Panel>
```

两张卡**固定高度 320**，不要让它随窗口拉伸 —— 图表在拉伸下会失真。

### 5.3 月历页

```tsx
<div className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
  <GlassCard className="flex min-h-[22rem] flex-col gap-5 self-start rounded-[24px] p-6">...</GlassCard>
  <GlassCard className="flex min-h-[18rem] min-w-0 flex-col rounded-[24px] p-5">...</GlassCard>
</div>
```

左卡 `self-start`（贴合内容高度，不与右卡等高），右卡撑满。日历格子边长夹在 `36..62px`。

### 5.4 热力图

- 格子**正方形 + 圆角**，行列间距**严格相等**
- 算法：`gap = min(availW/(cols/ratio+cols-1), availH/(rows/ratio+rows-1))`，`cell = gap/ratio`
  （`ratio`：周 0.34 / 月 0.28 / 年 0.16）
- **禁止**「先定格边长、再把余量摊到单方向间距」—— 会把列间距拉成 80px 而行间距只剩 6px
- 容器内部的顶部轴、左侧轴、网格全部 `absolute` 定位，切断 ResizeObserver 的反向撑大
- 周视图只有一行时格子夹 48px 上限，否则 7 格铺满会变成 60px 巨块

---

## 6. 交互规范

### 6.1 悬停提示

所有数据图元（热力图格、环形图段、折线点）**必须有悬停提示**，用自绘气泡，**不要用 `title` 属性**：

```tsx
<ChartTip x={x} y={y}>{label} · 完成 {n} 项</ChartTip>
```

- `title` 原生提示延迟约 1 秒，样式无法控制，且会被玻璃层遮挡
- 气泡统一深色底（`color-mix(in srgb, var(--app-ink) 90%, transparent)`）、反色文字
- 折线图用**竖向虚线参考线 + 最近点索引**命中，不要求指针精确落在 3px 圆点上
- 环形图悬停某段时，**其余段降到 `opacity 0.45`**，环心数字换成该段占比

### 6.2 点击区域

- 最小点击区 **32×32**
- 列表行的操作按钮默认隐藏，行悬停时出现（避免视觉噪音）
- 右键菜单只对「有意义的对象」开放：已完成任务不提供编辑入口，只保留删除

### 6.3 动效时长

| 类型 | 时长 | 缓动 |
|---|---|---|
| 颜色 / 透明度 | 120–180ms | `ease-out` |
| 位移 / 缩放 | 220–340ms | `cubic-bezier(0.22, 1, 0.36, 1)` |
| 玻璃游标滑移 | 380–420ms | 由引擎控制 |
| 弹窗出入场 | `opacity 180ms` + `scale 340ms` | 见 §4.7 |

尊重 `prefers-reduced-motion`：`.doit-pane` 已内置降级，新增长动效也要处理。

### 6.4 状态反馈

- **完成动画**：勾选后延迟 160ms 再移出列表，让用户看到勾选态
- **同步状态**：未同步 = 橘黄云 + 白上箭头；同步中 = 绿云 + 白箭头动画；成功 = 绿云 + 白对钩
- **空态**：图表无数据时给明确文案（如「这个区间还没有完成记录」），不要只留一圈灰底
- **错误**：用 `GlassToast`，文案说明「发生了什么 + 下一步做什么」，不要只抛错误码

---

## 7. 自检清单

提交 UI 改动的代码前，逐条确认：

- [ ] 新容器用的是 `GlassCard` / `GlassDialog` 等玻璃组件，不是 `<div className="bg-white/80">`
- [ ] 没有修改 `src/components/liquid-glass/` 下任何文件
- [ ] 左右分栏用的是 `lg:`，没有用 `xl:`
- [ ] 分类色从 `@theme` 令牌取，没有硬编码新色值
- [ ] 数字加了 `tabular-nums`
- [ ] 数据图元有自绘悬停提示，不是 `title`
- [ ] 浅色 / 深色两套主题都看过
- [ ] 玻璃容器背后有内容可折射（没有拍平背景）
- [ ] 动效时长 ≤ 340ms（玻璃游标除外）
- [ ] 有 `prefers-reduced-motion` 降级

---

## 8. 已知限制

| 限制 | 说明 |
|---|---|
| `linear()` 缓动 | macOS 旧版 WKWebView 不支持，弹窗动画需 `.doit-pane` 覆盖 |
| WebGL2 依赖 | 无 WebGL2 时玻璃退化为 CSS 磨砂（`backdrop-blur` + tint），功能不受影响 |
| 窗口最小宽度 | 860px；低于此宽度导航会换行 |
| 玻璃数量 | 同屏玻璃超过约 20 块时帧率下降，长列表请用普通行样式而非每行一块玻璃 |