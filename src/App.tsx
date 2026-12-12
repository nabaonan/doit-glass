import { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon } from '@hugeicons/core-free-icons'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogIcon,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { GlassStage } from '@/components/app/GlassStage'
import { Brand, NavTabs } from '@/components/app/TopBar'
import { StatusPills } from '@/components/app/StatusPills'
import { TodayView } from '@/views/TodayView'
import { StatsView } from '@/views/StatsView'
import { CalendarView } from '@/views/CalendarView'
import { SettingsView } from '@/views/SettingsView'
import { invokeCommand, isTauri } from '@/services/ipc'
import { flushSave } from '@/services/persistence'
import { useShortcuts } from '@/lib/shortcuts'
import { useStore } from '@/lib/store'
import { tasksStore, taskActions, syncSortPreference } from '@/stores/tasks'
import { settingsActions, settingsStore } from '@/stores/settings'
import { uiStore, uiActions } from '@/stores/ui'
import { syncStore, syncActions, registerSyncListeners } from '@/stores/sync'
import type { AppSettings, SnapshotV2 } from '@/domain/types'

/**
 * 应用根：玻璃舞台 + 顶栏 + 页面 + 全局对话框 / 提示。
 *
 * bootstrap 顺序（与桌面端一致）：
 *   load_settings → load_snapshot → taskActions.load → syncSortPreference → refreshToday
 * 之后注册同步事件监听、跨午夜校正定时器、关闭前 flushSave。
 */
export default function App(): React.ReactNode {
  const { page } = useStore(uiStore)
  const { loaded } = useStore(settingsStore)
  const [booting, setBooting] = useState(true)
  const bootedRef = useRef(false)

  useShortcuts()

  // —— 一次性 bootstrap ——
  useEffect(() => {
    // React 19 StrictMode 会在开发模式重放 effect，用 ref 保证只跑一次真实引导。
    if (bootedRef.current) return
    bootedRef.current = true

    void (async () => {
      await settingsActions.load()

      const snap = await invokeCommand<SnapshotV2>('load_snapshot')
      if (snap.ok && snap.value) {
        taskActions.load(snap.value)
      } else if (!snap.ok) {
        toast.error(`读取本地数据失败：${snap.error.message}`)
        taskActions.load({ version: 2, revision: 0, exportedAt: Date.now(), deviceId: 'doit-glass', lastSyncAt: null, categories: [], tasks: [] })
      }

      syncSortPreference()
      taskActions.refreshToday()
      await registerSyncListeners()
      setBooting(false)
    })()
  }, [])

  // —— 跨午夜 / 长时间挂起后的「今天」校正 ——
  useEffect(() => {
    const tick = (): void => taskActions.refreshToday()
    const timer = window.setInterval(tick, 60_000)
    const onFocus = (): void => tick()
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') tick()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // —— 关闭前落盘（Tauri 环境下 beforeunload 也会被触发）——
  useEffect(() => {
    const onBeforeUnload = (): void => {
      void flushSave()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // —— 同步 store 的 notice → toast ——
  const notice = useStore(syncStore).notice
  const lastNoticeId = useRef(0)
  useEffect(() => {
    if (!notice || notice.id === lastNoticeId.current) return
    lastNoticeId.current = notice.id
    if (notice.tone === 'success') toast.success(notice.text)
    else if (notice.tone === 'error') toast.error(notice.text)
    else toast(notice.text)
    syncActions.clearNotice()
  }, [notice])

  // —— 未启用同步时给一次温和提示（仅 Tauri 首次引导后）——
  useEffect(() => {
    if (booting || !loaded) return
    if (!isTauri()) return
    const webdav = settingsStore.get().settings.webdav
    if (!webdav.enabled && !webdav.url) {
      // 不打扰：只在控制台留痕，用户到设置页自行开启
      console.info('[doit-glass] WebDAV 同步未配置，可在设置页开启')
    }
  }, [booting, loaded])

  return (
    <>
      <GlassStage />

      <div className="relative z-10 flex h-full flex-col gap-3 px-5 pt-4 pb-5">
        <header className="flex shrink-0 items-center justify-between gap-4">
          {/* 品牌与主导航靠左，状态在右 */}
          <div className="flex items-center gap-4">
            <Brand />
            <NavTabs />
          </div>
          <StatusPills />
        </header>

        <main className="min-h-0 flex-1">
          {booting ? (
            <BootSkeleton />
          ) : (
            <>
              {page === 'today' && <TodayView />}
              {page === 'stats' && <StatsView />}
              {page === 'calendar' && <CalendarView />}
              {page === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      <ConfirmDeleteDialog />
      <GlassToaster />
    </>
  )
}

/** 首屏骨架：避免玻璃引擎接管前内容跳动。 */
function BootSkeleton(): React.ReactNode {
  return (
    <div className="flex h-full flex-col gap-3" aria-busy>
      <div className="app-panel h-12 animate-pulse" />
      <div className="app-panel flex-1 animate-pulse" />
      <div className="app-panel h-14 animate-pulse" />
    </div>
  )
}

/** 删除任务确认（含子任务时提示影响面）。 */
function ConfirmDeleteDialog(): React.ReactNode {
  const { confirmDeleteFor } = useStore(uiStore)
  const state = useStore(tasksStore)
  const node = confirmDeleteFor ? state.index.get(confirmDeleteFor) : undefined
  const liveSubs = node ? (node.subs ?? []).filter((s) => s.deletedAt === null).length : 0

  function confirm(): void {
    if (confirmDeleteFor) {
      taskActions.remove(confirmDeleteFor)
      toast.success('已删除')
    }
    uiActions.closeDelete()
  }

  return (
    <GlassDialog alert open={confirmDeleteFor !== null} onOpenChange={(o) => { if (!o) uiActions.closeDelete() }}>
      <GlassDialogContent className="doit-pane">
        <GlassDialogIcon>
          <HugeiconsIcon icon={Delete02Icon} />
        </GlassDialogIcon>
        <GlassDialogTitle>删除「{node?.title ?? ''}」？</GlassDialogTitle>
        <GlassDialogDescription>
          {liveSubs > 0
            ? `这条待办下还有 ${liveSubs} 个子任务，会一并删除。删除会同步到其它设备。`
            : '删除会同步到其它设备；这条待办将不再出现在今日列表。'}
        </GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose onClick={() => uiActions.closeDelete()}>取消</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={confirm}>
            删除
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}