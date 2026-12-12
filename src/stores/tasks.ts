import { createStore } from '@/lib/store'
import { DEFAULT_CATEGORY_COLOR, normalizeCategoryColor } from '@/domain/color'
import { startOfToday } from '@/domain/date'
import { emptySnapshot, fromSnapshot, toSnapshot, validateSnapshot } from '@/domain/snapshot'
import {
  createSubtask,
  liveSubs,
  markDeleted,
  newUid,
  recalcUp,
  repairSnapshotTasks,
  showInToday,
  sortTopByPriority,
  todayStats,
} from '@/domain/taskTree'
import { scheduleSave } from '@/services/persistence'
import { settingsActions, settingsStore } from './settings'
import { DEVICE_ID } from '@/constants'
import type { Category, Priority, SnapshotV2, TaskNode } from '@/domain/types'

export interface TasksState {
  snapshot: SnapshotV2
  root: TaskNode[]
  index: Map<string, TaskNode>
  categories: Category[]
  filter: string
  collapsed: Record<string, boolean>
  inlineEditFor: string | null
  inlineSubFor: string | null
  today: number
  sortByPriority: boolean
  deviceId: string
  revision: number
  dirty: boolean
}

const initialState: TasksState = {
  snapshot: emptySnapshot(DEVICE_ID),
  root: [],
  index: new Map(),
  categories: [],
  filter: 'all',
  collapsed: {},
  inlineEditFor: null,
  inlineSubFor: null,
  today: startOfToday(),
  sortByPriority: false,
  deviceId: DEVICE_ID,
  revision: 0,
  dirty: false,
}

export const tasksStore = createStore<TasksState>(initialState)

/** 通知外部（同步 store / 视图）数据发生了业务性变化。 */
const dirtyListeners = new Set<() => void>()
export function onDirtyChange(fn: () => void): () => void {
  dirtyListeners.add(fn)
  return () => dirtyListeners.delete(fn)
}

function emitDirty(): void {
  for (const fn of dirtyListeners) fn()
}

function rebuildIndex(root: TaskNode[]): Map<string, TaskNode> {
  const map = new Map<string, TaskNode>()
  const walk = (nodes: TaskNode[]) => {
    for (const n of nodes) {
      map.set(n.uid, n)
      walk(n.subs ?? [])
    }
  }
  walk(root)
  return map
}

/** 统一写入链：改树 → toSnapshot → 防抖落盘 → dirty。组件不得直接改 Task 字段。 */
function touch(partial: Partial<TasksState>): void {
  const state = tasksStore.get()
  const revision = partial.revision ?? state.revision + 1
  const root = partial.root ?? state.root
  const categories = partial.categories ?? state.categories
  const snapshot = toSnapshot(root, categories, {
    revision,
    exportedAt: Date.now(),
    deviceId: state.deviceId,
    lastSyncAt: state.snapshot.lastSyncAt,
  })
  const next: TasksState = {
    ...state,
    ...partial,
    root,
    categories,
    revision,
    snapshot,
    dirty: true,
    // 调用方可能已传入更精确的索引（例如刚新建还没进树的节点），优先使用
    index: partial.index ?? rebuildIndex(root),
  }
  tasksStore.set(next)
  scheduleSave(snapshot)
  emitDirty()
}

function mutableNode(uid: string): TaskNode | undefined {
  return tasksStore.get().index.get(uid)
}

function nowStamp(): number {
  return Date.now()
}

/** 分类写入的纯逻辑：按可见分类去重，墓碑分类名可复用。 */
function commitCategories(inputs: Array<{ name: string; color: string }>): number {
  const state = tasksStore.get()
  const visible = state.categories.filter((c) => c.deletedAt === null)
  const existing = new Set(visible.map((c) => c.name))
  const now = Date.now()
  const added: Category[] = []
  for (const input of inputs) {
    const name = input.name.trim()
    if (!name || existing.has(name)) continue
    existing.add(name)
    added.push({
      name,
      color: normalizeCategoryColor(input.color),
      sortOrder: visible.length + added.length,
      updatedAt: now,
      deletedAt: null,
    })
  }
  if (!added.length) return 0
  touch({ categories: [...state.categories, ...added] })
  return added.length
}

export const taskActions = {
  load(input: SnapshotV2): void {
    const check = validateSnapshot(input)
    // 历史脏数据（删子任务未重算父任务）在载入与同步合并后统一自愈。
    const healed = repairSnapshotTasks(check.ok ? input : emptySnapshot(DEVICE_ID), startOfToday())
    const safe = healed.snapshot
    const parsed = fromSnapshot(safe)
    tasksStore.set({
      ...tasksStore.get(),
      root: parsed.root,
      categories: parsed.categories,
      index: rebuildIndex(parsed.root),
      snapshot: safe,
      revision: safe.revision,
      deviceId: safe.deviceId,
      dirty: false,
      inlineEditFor: null,
      inlineSubFor: null,
      today: startOfToday(),
    })
    if (healed.changed > 0) scheduleSave(safe)
  },

  createTop(title: string, category: string, priority: Priority = 2): void {
    const trimmed = title.trim()
    if (!trimmed) return
    const now = nowStamp()
    const node: TaskNode = {
      uid: newUid(),
      parentUid: null,
      title: trimmed,
      category,
      priority,
      done: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      depth: 0,
      sortOrder: -1,
      subs: [],
    }
    touch({ root: [node, ...tasksStore.get().root] })
  },

  createSub(parentUid: string, title: string): void {
    const state = tasksStore.get()
    const parent = mutableNode(parentUid)
    if (!parent || !title.trim() || parent.done) return
    const child = createSubtask(parent, title.trim(), nowStamp())
    parent.subs = [child, ...parent.subs]
    // 展开祖先链
    const collapsed = { ...state.collapsed, [parentUid]: false }
    let cur: TaskNode | undefined = parent
    while (cur?.parentUid) {
      collapsed[cur.parentUid] = false
      cur = mutableNode(cur.parentUid)
    }
    // 先把新子任务加入索引，再冒起重算父任务完成态（新建的子任务必未完成 → 父任务回到未完成）
    const nextIndex = rebuildIndex(state.root)
    nextIndex.set(child.uid, child)
    recalcUp(child.uid, nextIndex, state.today)
    touch({ root: [...state.root], collapsed, index: nextIndex })
  },

  rename(uid: string, title: string): void {
    const node = mutableNode(uid)
    if (!node || !title.trim()) return
    node.title = title.trim()
    node.updatedAt = nowStamp()
    touch({ root: [...tasksStore.get().root] })
  },

  setPriority(uid: string, priority: Priority): void {
    const node = mutableNode(uid)
    if (!node) return
    node.priority = priority
    node.updatedAt = nowStamp()
    touch({ root: [...tasksStore.get().root] })
  },

  /** 设置顶级任务分类；子任务分类永远跟随父任务，必须递归同步。 */
  setCategory(uid: string, name: string): void {
    const node = mutableNode(uid)
    if (!node || node.parentUid !== null) return
    const stamp = nowStamp()
    node.category = name
    node.updatedAt = stamp
    const walk = (kids: TaskNode[]) => {
      for (const kid of kids) {
        if (kid.deletedAt !== null) continue
        kid.category = name
        kid.updatedAt = stamp
        walk(kid.subs ?? [])
      }
    }
    walk(node.subs ?? [])
    touch({ root: [...tasksStore.get().root] })
  },

  /** 标记完成（单向）：含子任务的父任务完成态由子任务推导，不能直接点。 */
  toggleDone(uid: string): void {
    const state = tasksStore.get()
    const node = mutableNode(uid)
    if (!node || node.done || liveSubs(node).length > 0) return
    node.done = true
    node.completedAt = state.today
    node.updatedAt = nowStamp()
    recalcUp(uid, state.index, state.today)
    touch({ root: [...state.root] })
  },

  remove(uid: string): void {
    const state = tasksStore.get()
    markDeleted(uid, state.index, nowStamp())
    // 删除子任务后剩余子任务可能已全部完成，必须冒起重算父任务。
    recalcUp(uid, state.index, state.today)
    touch({ root: [...state.root] })
  },

  addCategories(inputs: Array<{ name: string; color: string }>): number {
    return commitCategories(inputs)
  },

  /** 编辑分类：改名 + 改色，改名时同步迁移所有引用旧名的任务（含墓碑）。 */
  editCategory(oldName: string, nextName: string, color: string): { ok: boolean; reason?: string } {
    const state = tasksStore.get()
    const name = nextName.trim()
    if (!name) return { ok: false, reason: '分类名称不能为空' }
    const target = state.categories.find((c) => c.name === oldName)
    if (!target) return { ok: false, reason: '分类不存在' }
    if (name !== oldName && state.categories.some((c) => c.name === name && c.deletedAt === null)) {
      return { ok: false, reason: `分类「${name}」已存在` }
    }
    const now = Date.now()
    const categories = state.categories.map((c) =>
      c.name === oldName ? { ...c, name, color: normalizeCategoryColor(color), updatedAt: now } : c)
    let root = state.root
    if (name !== oldName) {
      const walk = (nodes: TaskNode[]) => {
        for (const n of nodes) {
          if (n.category === oldName) n.category = name
          walk(n.subs ?? [])
        }
      }
      walk(root)
      root = [...root]
    }
    touch({ categories, root })
    return { ok: true }
  },

  /** 删除分类：任务改无分类，分类打墓碑（不是物理删除），当前筛选若是它也回退全部。 */
  removeCategory(name: string): number {
    const state = tasksStore.get()
    let affected = 0
    const now = Date.now()
    const walk = (nodes: TaskNode[]) => {
      for (const n of nodes) {
        if (n.deletedAt === null && n.category === name) { n.category = ''; affected += 1 }
        walk(n.subs ?? [])
      }
    }
    walk(state.root)
    const categories = state.categories.map((c) =>
      c.name === name && c.deletedAt === null ? { ...c, deletedAt: now, updatedAt: now } : c)
    const filter = state.filter === name ? 'all' : state.filter
    touch({ categories, root: [...state.root], filter })
    return affected
  },

  setFilter(next: string): void {
    tasksStore.set((s) => ({ ...s, filter: next, inlineEditFor: null, inlineSubFor: null }))
  },

  setSortByPriority(enabled: boolean): void {
    tasksStore.set((s) => ({ ...s, sortByPriority: enabled }))
  },

  toggleSortByPriority(): void {
    const next = !tasksStore.get().sortByPriority
    tasksStore.set((s) => ({ ...s, sortByPriority: next }))
    void settingsActions.patch({ sortByPriority: next })
  },

  toggleCollapsed(uid: string): void {
    const state = tasksStore.get()
    tasksStore.set((s) => ({ ...s, collapsed: { ...state.collapsed, [uid]: !state.collapsed[uid] } }))
  },

  setInlineEdit(uid: string | null): void {
    tasksStore.set((s) => ({ ...s, inlineEditFor: uid, inlineSubFor: uid ? null : s.inlineSubFor }))
  },

  setInlineSub(uid: string | null): void {
    tasksStore.set((s) => ({ ...s, inlineSubFor: uid, inlineEditFor: uid ? null : s.inlineEditFor }))
  },

  markClean(): void {
    tasksStore.set((s) => ({ ...s, dirty: false }))
    emitDirty()
  },

  refreshToday(): void {
    const next = startOfToday()
    if (next !== tasksStore.get().today) tasksStore.set((s) => ({ ...s, today: next }))
  },

  toSnapshotValue(): SnapshotV2 {
    return tasksStore.get().snapshot
  },
}

// —— 派生选择器（等价于 Pinia 的 computed，调用时按需计算）——

export function selectVisibleCategories(state: TasksState = tasksStore.get()): Category[] {
  return state.categories.filter((c) => c.deletedAt === null)
}

export function selectTodayNodes(state: TasksState = tasksStore.get()): TaskNode[] {
  return state.root.filter((n) => showInToday(n, 'all', state.today))
}

export function selectStats(state: TasksState = tasksStore.get()): { total: number; done: number; remaining: number } {
  return todayStats(state.root, state.today)
}

export function selectVisibleNodes(state: TasksState = tasksStore.get()): TaskNode[] {
  return sortTopByPriority(
    state.root.filter((n) => showInToday(n, state.filter, state.today)),
    state.sortByPriority,
  )
}

export function selectCurrentCategory(state: TasksState = tasksStore.get()): string {
  if (state.filter !== 'all') return state.filter
  return selectVisibleCategories(state)[0]?.name ?? ''
}

/** 完成态主色：选中分类时跟随分类色，全部时回退薄荷绿。 */
export function selectDoneColor(state: TasksState = tasksStore.get()): string {
  if (state.filter === 'all') return DEFAULT_CATEGORY_COLOR
  const cat = selectVisibleCategories(state).find((c) => c.name === state.filter)
  return normalizeCategoryColor(cat?.color)
}

/** 某个分类下未完成的顶级待办数。 */
export function selectCategoryOpenCount(name: string, state: TasksState = tasksStore.get()): number {
  let count = 0
  for (const n of state.root) {
    if (n.deletedAt === null && n.category === name && !n.done) count += 1
  }
  return count
}

/** 某个分类下仍存在的任务数（顶级 + 子任务，排除墓碑）。 */
export function selectCategoryTaskCount(name: string, state: TasksState = tasksStore.get()): number {
  let count = 0
  const walk = (nodes: TaskNode[]) => {
    for (const n of nodes) {
      if (n.deletedAt === null && n.category === name) count += 1
      walk(n.subs ?? [])
    }
  }
  walk(state.root)
  return count
}

/** 让 tasksStore 的初始 sortByPriority 与 settings 对齐。 */
export function syncSortPreference(): void {
  const enabled = settingsStore.get().settings.sortByPriority
  if (enabled !== tasksStore.get().sortByPriority) {
    tasksStore.set((s) => ({ ...s, sortByPriority: enabled }))
  }
}