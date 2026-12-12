import { listen } from '@tauri-apps/api/event'
import { createStore } from '@/lib/store'
import { appError } from '@/domain/errors'
import { merge3 } from '@/domain/merge'
import { repairSnapshotTasks } from '@/domain/taskTree'
import { invokeCommand, isTauri } from '@/services/ipc'
import { testWebDav } from '@/services/webdav'
import { tasksStore, taskActions, onDirtyChange } from './tasks'
import { settingsStore, settingsActions } from './settings'
import type { AppError, ErrorCode, SnapshotV2, SyncStateKind, WebDavConfig } from '@/domain/types'

interface ProgressPayload {
  jobId: string
  phase: string
  percent: number
  remote?: SnapshotV2
  base?: SnapshotV2 | null
}

interface StatePayload {
  kind: SyncStateKind
  lastSyncAt: number | null
  revision: number
  error?: { code: string; message: string } | null
  jobId?: string | null
}

export interface SyncState {
  syncing: boolean
  error: AppError | null
  lastSyncAt: number | null
  manualOff: boolean
  /** 只有「测试连接成功」或「完成过一次同步」才置位。 */
  verified: boolean
  progress: string
  pendingRemoteUids: string[]
  /** 同步完成后需要提示的文案（由 App 消费成 toast）。 */
  notice: { id: number; text: string; tone: 'success' | 'error' | 'info' } | null
}

export const syncStore = createStore<SyncState>({
  syncing: false,
  error: null,
  lastSyncAt: null,
  manualOff: false,
  verified: false,
  progress: '',
  pendingRemoteUids: [],
  notice: null,
})

let noticeSeq = 0

function notify(text: string, tone: 'success' | 'error' | 'info'): void {
  noticeSeq += 1
  syncStore.set((s) => ({ ...s, notice: { id: noticeSeq, text, tone } }))
}

/** sync.kind 优先级：off → error → syncing → ready → dirty → synced。 */
export function selectSyncKind(): SyncStateKind {
  const s = syncStore.get()
  const webdavEnabled = settingsStore.get().settings.webdav.enabled
  if (s.manualOff || !webdavEnabled) return 'off'
  if (s.error) return 'error'
  if (s.syncing) return 'syncing'
  if (!s.verified) return 'ready'
  return tasksStore.get().dirty ? 'dirty' : 'synced'
}

export const selectIsSyncing = (): boolean =>
  syncStore.get().syncing || selectSyncKind() === 'syncing'

// 本地数据变动时清掉上一次的错误提示（与桌面端 watch(tasks.dirty) 行为一致）
onDirtyChange(() => {
  const s = syncStore.get()
  if (tasksStore.get().dirty && s.error) syncStore.set((prev) => ({ ...prev, error: null }))
})

let listenersRegistered = false

/**
 * 与 Rust 的合并握手：收到 merge-required 后由 TS 领域层合并，
 * 再 save_snapshot(merged) 唤醒 Rust 继续 PUT。Rust 不实现任何业务合并规则。
 */
export async function registerSyncListeners(): Promise<void> {
  if (listenersRegistered || !isTauri()) return
  listenersRegistered = true

  await listen<ProgressPayload>('sync://progress', async (event) => {
    const p = event.payload
    syncStore.set((s) => ({ ...s, progress: `${p.phase} ${p.percent}%` }))
    if (p.phase !== 'merge-required' || !p.remote) return
    const remoteUids = p.remote.tasks.filter((t) => t.deletedAt === null).map((t) => t.uid)
    syncStore.set((s) => ({ ...s, pendingRemoteUids: remoteUids }))
    try {
      const local = tasksStore.get()
      const result = merge3(local.snapshot, p.remote, p.base ?? null, { now: Date.now() })
      // 合并可能带来新的墓碑或远端已完成任务，上传前先校正父任务完成态。
      const healed = repairSnapshotTasks(result.snapshot, local.today).snapshot
      const saved = await invokeCommand('save_snapshot', { snapshot: healed })
      if (!saved.ok) throw new Error(saved.error.message)
      taskActions.load(healed)
      notify(`已合并 ${result.changed} 条变更`, 'info')
    } catch (e) {
      syncStore.set((s) => ({
        ...s,
        error: appError('E_CONFLICT_MERGE', e instanceof Error ? e.message : '合并失败'),
      }))
    }
  })

  await listen<StatePayload>('sync://state', (event) => {
    const s = event.payload
    if (s.kind === 'syncing') {
      syncStore.set((prev) => ({ ...prev, syncing: true }))
    } else if (s.kind === 'synced') {
      const state = syncStore.get()
      // 远端有、本地连墓碑都没有的任务必须出现在合并结果里，否则不能谎报「已同步」。
      const localUids = new Set(tasksStore.get().snapshot.tasks.map((t) => t.uid))
      const missed = state.pendingRemoteUids.filter((uid) => !localUids.has(uid))
      if (missed.length) {
        syncStore.set((prev) => ({
          ...prev,
          syncing: false,
          pendingRemoteUids: [],
          error: appError('E_CONFLICT_MERGE', `${missed.length} 条远端任务未进入本地快照`),
        }))
        notify(`同步未完成：${missed.length} 条远端任务未合并，请重试`, 'error')
        return
      }
      taskActions.markClean()
      syncStore.set((prev) => ({
        ...prev,
        syncing: false,
        error: null,
        verified: true,
        lastSyncAt: s.lastSyncAt,
        pendingRemoteUids: [],
      }))
      notify('已与远程同步', 'success')
    } else if (s.kind === 'error') {
      const error = s.error
        ? { code: s.error.code as ErrorCode, message: s.error.message }
        : appError('E_UNKNOWN')
      syncStore.set((prev) => ({ ...prev, syncing: false, pendingRemoteUids: [], error }))
      notify(`同步失败：${error.message}`, 'error')
    } else {
      syncStore.set((prev) => ({ ...prev, syncing: false }))
    }
  })
}

export const syncActions = {
  async syncNow(): Promise<void> {
    const state = syncStore.get()
    if (state.syncing) return
    if (state.manualOff || !settingsStore.get().settings.webdav.enabled) {
      notify('尚未设置同步 · 请到设置页填写并开启 WebDAV 同步', 'info')
      return
    }
    syncStore.set((s) => ({ ...s, syncing: true, error: null, pendingRemoteUids: [] }))
    const result = await invokeCommand<{ jobId: string }>('sync_now')
    if (!result.ok) {
      syncStore.set((s) => ({ ...s, error: result.error, syncing: false }))
      notify(`同步失败：${result.error.message}`, 'error')
      return
    }
    // 非 Tauri 降级环境没有事件驱动，直接对齐
    if (!isTauri()) syncStore.set((s) => ({ ...s, syncing: false, verified: true, lastSyncAt: Date.now() }))
  },

  async testConnection(config: WebDavConfig, password: string): Promise<string> {
    const result = await testWebDav(config, password)
    if (!result.ok) {
      syncStore.set((s) => ({ ...s, error: { code: 'E_WEBDAV_AUTH', message: result.message } }))
    } else {
      syncStore.set((s) => ({ ...s, error: null, verified: true }))
    }
    return result.message
  },

  async setEnabled(enabled: boolean): Promise<void> {
    syncStore.set((s) => ({ ...s, manualOff: !enabled }))
    await settingsActions.patch({
      webdav: { ...settingsStore.get().settings.webdav, enabled },
    })
  },

  clearNotice(): void {
    syncStore.set((s) => ({ ...s, notice: null }))
  },
}