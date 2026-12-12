import { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import type { IconSvgElement } from '@hugeicons/react'
import {
  Alert02Icon,
  ArrowUpRight01Icon,
  CloudIcon,
  Delete02Icon,
  Download04Icon,
  InformationCircleIcon,
  Key01Icon,
  PaletteIcon,
  PowerIcon,
  Refresh01Icon,
} from '@hugeicons/core-free-icons'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { invokeCommand, isTauri } from '@/services/ipc'
import {
  checkForUpdate,
  displayVersion,
  downloadUpdate,
  hasUpdate,
} from '@/services/update'
import type { CheckUpdateResult } from '@/services/update'
import { useStore } from '@/lib/store'
import { settingsStore, settingsActions } from '@/stores/settings'
import { syncStore, syncActions, selectSyncKind } from '@/stores/sync'
import type { ThemeName, WebDavConfig } from '@/domain/types'

/** 设置分区标题。 */
function Section({ title, icon, children }: { title: string; icon: IconSvgElement; children: React.ReactNode }): React.ReactNode {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-1.5 px-1 text-[12.5px] font-bold tracking-wide uppercase" style={{ color: 'var(--app-ink-3)' }}>
        <HugeiconsIcon icon={icon} className="size-3.5" />
        {title}
      </h3>
      <GlassCard
        live
        material="clear"
        tint={0.05}
        blur={0}
        optics={{ frostMix: 0, frostEdge: 1, saturation: 1.15, refraction: 0.7, shadow: 0.5 }}
        className="flex flex-col divide-y rounded-[24px]"
        style={{ borderColor: 'color-mix(in srgb, var(--app-ink) 7%, transparent)' }}
      >
        {children}
      </GlassCard>
    </section>
  )
}

/** 一行字段：左侧标签，右侧控件（或整行内容）。 */
function Field({ label, hint, children, stack }: { label: string; hint?: React.ReactNode; children: React.ReactNode; stack?: boolean }): React.ReactNode {
  return (
    <div
      className={`flex gap-4 px-4 py-3.5 ${stack ? 'flex-col items-stretch' : 'items-center justify-between'}`}
      style={{ borderColor: 'color-mix(in srgb, var(--app-ink) 7%, transparent)' }}
    >
      <div className="shrink-0">
        <p className="text-[13.5px] font-semibold" style={{ color: 'var(--app-ink-2)' }}>{label}</p>
        {hint ? <p className="mt-1 max-w-[19rem] text-[11.5px] leading-relaxed" style={{ color: 'var(--app-ink-3)' }}>{hint}</p> : null}
      </div>
      <div className={stack ? 'w-full' : 'flex min-w-0 items-center justify-end gap-2'}>{children}</div>
    </div>
  )
}

const SYNC_LABEL: Record<string, string> = {
  synced: '已与远程同步',
  dirty: '有未同步更改',
  syncing: '同步中…',
  ready: '已开启暂未同步',
  error: '同步异常',
  off: '同步已关闭',
}

/** 设置页：外观 / WebDAV 同步 / 系统 / 关于。 */
export function SettingsView(): React.ReactNode {
  const { settings, webdavPassword, keyringAvailable } = useStore(settingsStore)
  useStore(syncStore)
  const kind = selectSyncKind()

  const [url, setUrl] = useState(settings.webdav.url)
  const [username, setUsername] = useState(settings.webdav.username)
  const [password, setPassword] = useState(webdavPassword)
  const [urlTouched, setUrlTouched] = useState(false)

  // 自启 / 版本 / 更新
  const [autostart, setAutostart] = useState(false)
  const [currentVersion, setCurrentVersion] = useState('0.1.0')
  const [checking, setChecking] = useState(false)
  const [updateInfo, setUpdateInfo] = useState<CheckUpdateResult | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [dlReceived, setDlReceived] = useState(0)
  const [dlTotal, setDlTotal] = useState(0)
  const [dlPath, setDlPath] = useState('')

  useEffect(() => {
    setUrl(settings.webdav.url)
    setUsername(settings.webdav.username)
  }, [settings.webdav.url, settings.webdav.username])

  useEffect(() => {
    if (!isTauri()) return
    void (async () => {
      const meta = await invokeCommand<{ version: string }>('app_metadata')
      if (meta.ok) setCurrentVersion(meta.value.version)
      const auto = await invokeCommand<boolean>('get_autostart')
      if (auto.ok) setAutostart(auto.value)
    })()
  }, [])

  const urlBad = urlTouched && Boolean(url.trim()) && !/^https?:\/\/\S+$/i.test(url.trim())
  const canSave =
    !urlBad &&
    Boolean(url.trim()) &&
    Boolean(username.trim()) &&
    Boolean(password || settings.webdav.passwordRef)

  function buildConfig(): WebDavConfig {
    return {
      enabled: settings.webdav.enabled,
      url: url.trim(),
      username: username.trim(),
      passwordRef: settings.webdav.passwordRef,
      rootPath: settings.webdav.rootPath,
    }
  }

  async function testConnection(): Promise<void> {
    const message = await syncActions.testConnection(buildConfig(), password)
    if (message.startsWith('连接成功')) toast.success(message)
    else toast.error(message)
  }

  async function save(): Promise<void> {
    await settingsActions.saveWebdav(buildConfig(), password)
    toast.success('凭据已写入系统钥匙串，配置不含明文密码')
    await syncActions.syncNow()
  }

  async function clearSecret(): Promise<void> {
    await settingsActions.clearWebdavSecret()
    setPassword('')
    toast.info('已清除系统钥匙串中的凭据')
  }

  function setTheme(theme: ThemeName): void {
    void settingsActions.setTheme(theme)
  }

  function toggleSync(enabled: boolean): void {
    void settingsActions.patch({ webdav: { ...settings.webdav, enabled } })
  }

  async function toggleAutostart(next: boolean): Promise<void> {
    if (!isTauri()) {
      toast.info('桌面端才支持开机自启')
      return
    }
    const result = await invokeCommand('set_autostart', { enabled: next })
    if (result.ok) {
      setAutostart(next)
      toast.success(next ? '已开启开机自启' : '已关闭开机自启')
    } else {
      toast.error(`设置开机自启失败：${result.error.message}`)
    }
  }

  async function checkUpdate(): Promise<void> {
    if (!isTauri()) {
      toast.info('桌面端才支持检查更新')
      return
    }
    setChecking(true)
    setUpdateInfo(null)
    setDlPath('')
    try {
      const result = await checkForUpdate()
      if (!result.ok) {
        toast.error(`检查更新失败：${result.error.message}`)
        return
      }
      if (!hasUpdate(currentVersion, result.value.latestTag)) {
        toast.success(`已是最新版本（${displayVersion(currentVersion)}）`)
        return
      }
      setUpdateInfo(result.value)
    } finally {
      setChecking(false)
    }
  }

  async function runDownload(): Promise<void> {
    if (!updateInfo?.asset) {
      toast.info('远端没有可下载的安装包')
      return
    }
    setDownloading(true)
    setDlReceived(0)
    setDlTotal(updateInfo.asset.size || 0)
    try {
      const result = await downloadUpdate(updateInfo.asset.url, {
        onProgress: (received, total) => {
          setDlReceived(received)
          if (total) setDlTotal(total)
        },
        onDone: (path) => setDlPath(path),
      })
      if (!result.ok) {
        toast.error(`下载失败：${result.error.message}`)
        return
      }
      toast.success(`已下载：${result.value.replace(/^.*\//, '')}`)
      setDlPath(result.value)
    } finally {
      setDownloading(false)
    }
  }

  function openReleases(): void {
    const url = updateInfo?.htmlUrl ?? 'https://github.com/nabaonan/doit-glass/releases'
    void invokeCommand('open_external', { url })
  }

  const dlPercent = dlTotal ? Math.min(100, Math.round((dlReceived / dlTotal) * 100)) : 0
  const syncColor =
    kind === 'synced' ? '#34C7A8' : kind === 'error' ? '#DE5B55' : kind === 'dirty' ? '#E08A34' : kind === 'syncing' ? '#4A86D6' : 'var(--app-ink-3)'

  return (
    <div className="app-scroll flex h-full flex-col gap-5 overflow-y-auto pb-2 pr-1">
      {/* —— 外观 —— */}
      <Section title="外观" icon={PaletteIcon}>
        <Field label="主题">
          <Switch
            size="md"
            checked={settings.theme === 'dark'}
            onChange={(v) => setTheme(v ? 'dark' : 'light')}
            label="深夜模式"
            labelSide="left"
            color="#34C7A8"
          />
        </Field>
      </Section>

      {/* —— WebDAV 同步 —— */}
      <Section title="WebDAV 同步" icon={CloudIcon}>
        <Field label="同步状态">
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: syncColor }}>
            <span className="chip-dot" style={{ background: syncColor }} aria-hidden />
            {SYNC_LABEL[kind] ?? kind}
          </span>
        </Field>

        <Field label="启用同步" hint="开启后可与手机端、终端版共用同一个 doit-backup.json。">
          <Switch
            size="md"
            checked={settings.webdav.enabled}
            onChange={toggleSync}
            label="启用 WebDAV 同步"
            labelSide="left"
            color="#34C7A8"
          />
        </Field>

        {settings.webdav.enabled && (
          <>
            <Field label="服务器地址" stack>
              <GlassInput
                aria-label="WebDAV 服务器地址"
                placeholder="https://dav.example.com/doit/"
                value={url}
                onValueChange={(v) => setUrl(String(v))}
                onBlur={() => setUrlTouched(true)}
                size="md"
                className={`w-full ${urlBad ? 'outline outline-1 outline-[#DE5B55]' : ''}`}
              />
            </Field>
            <Field label="账号" stack>
              <GlassInput
                aria-label="WebDAV 账号"
                placeholder="WebDAV 用户名"
                value={username}
                onValueChange={(v) => setUsername(String(v))}
                size="md"
                className="w-full"
              />
            </Field>
            <Field
              label="密码 / 令牌"
              hint="只在输入框与进程内存中存在，提交后写入系统钥匙串；配置文件、日志、错误信息与备份均不含明文。"
              stack
            >
              <GlassInput
                aria-label="WebDAV 密码"
                type="password"
                autoComplete="new-password"
                placeholder="仅写入系统钥匙串，绝不落盘"
                start={<HugeiconsIcon icon={Key01Icon} />}
                value={password}
                onValueChange={(v) => setPassword(String(v))}
                size="md"
                className="w-full"
              />
            </Field>
            <Field label="操作">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <GlassButton
                  size="md"
                  icon={<HugeiconsIcon icon={Delete02Icon} />}
                  iconPosition="start"
                  onClick={() => void clearSecret()}
                >
                  清除凭据
                </GlassButton>
                <GlassButton
                  size="md"
                  icon={<HugeiconsIcon icon={Refresh01Icon} />}
                  iconPosition="start"
                  onClick={() => void testConnection()}
                >
                  测试连接
                </GlassButton>
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-[#34C7A8] text-white disabled:opacity-40"
                  disabled={!canSave}
                  onClick={() => void save()}
                >
                  保存并同步
                </GlassButton>
              </div>
            </Field>
            {!keyringAvailable && (
              <Field label="钥匙串不可用">
                <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: '#DE5B55' }}>
                  <HugeiconsIcon icon={Alert02Icon} className="size-4" />
                  当前环境无法写入系统钥匙串，凭据仅在本次会话内有效。
                </span>
              </Field>
            )}
          </>
        )}
      </Section>

      {/* —— 系统 —— */}
      <Section title="系统" icon={PowerIcon}>
        <Field label="开机自启" hint="登录系统时自动启动 doit glass（经系统自启服务注册，不写注册表 / plist）。">
          <Switch
            size="md"
            checked={autostart}
            onChange={(v) => void toggleAutostart(v)}
            label="登录时自动启动"
            labelSide="left"
            color="#34C7A8"
          />
        </Field>
        <Field label="同步文件" hint="与手机端、终端版共用同一份快照，数据契约 v2。">
          <code className="rounded-md px-2 py-1 text-[12px] font-semibold" style={{ background: 'color-mix(in srgb, var(--app-ink) 6%, transparent)', color: 'var(--app-ink-2)' }}>
            doit-backup.json
          </code>
        </Field>
      </Section>

      {/* —— 关于 —— */}
      <Section title="关于" icon={InformationCircleIcon}>
        <Field label="版本">
          <div className="flex items-center gap-2">
            <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: 'var(--app-ink-2)' }}>
              doit-glass {displayVersion(currentVersion)} · 数据契约 v2
            </span>
            <GlassButton
              size="sm"
              disabled={checking || downloading}
              icon={<HugeiconsIcon icon={Refresh01Icon} />}
              iconPosition="start"
              onClick={() => void checkUpdate()}
            >
              {checking ? '检查中…' : '检查更新'}
            </GlassButton>
          </div>
        </Field>

        {(updateInfo || downloading || dlPath) && (
          <div className="flex flex-col gap-2.5 px-4 py-3.5">
            {updateInfo && (
              <p className="text-[13px]" style={{ color: 'var(--app-ink-2)' }}>
                发现新版本{' '}
                <b style={{ color: 'var(--app-ink)' }}>{displayVersion(updateInfo.latestTag)}</b>
                {updateInfo.asset ? <span style={{ color: 'var(--app-ink-3)' }}>（{updateInfo.asset.name}）</span> : null}
              </p>
            )}

            {downloading && (
              <div className="flex flex-col gap-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--app-ink) 10%, transparent)' }}>
                  <div className="h-full rounded-full transition-[width]" style={{ width: `${dlPercent}%`, background: '#34C7A8' }} />
                </div>
                <span className="text-[11.5px] font-semibold tabular-nums" style={{ color: 'var(--app-ink-3)' }}>
                  {dlPercent}%{dlReceived > 0 ? `（${(dlReceived / 1048576).toFixed(1)}MB / ${dlTotal ? (dlTotal / 1048576).toFixed(1) : '?'}MB）` : ''}
                </span>
              </div>
            )}

            {dlPath && !downloading && (
              <p className="break-all text-[12px] font-semibold" style={{ color: '#34C7A8' }}>
                已下载：{dlPath}
              </p>
            )}

            {updateInfo && (
              <div className="flex flex-wrap items-center gap-2">
                {updateInfo.asset && (
                  <GlassButton
                    size="md"
                    material="tinted"
                    className="bg-[#34C7A8] text-white disabled:opacity-40"
                    disabled={downloading}
                    icon={<HugeiconsIcon icon={Download04Icon} />}
                    iconPosition="start"
                    onClick={() => void runDownload()}
                  >
                    {downloading ? '下载中…' : dlPath ? '重新下载' : '下载安装包'}
                  </GlassButton>
                )}
                <GlassButton
                  size="md"
                  icon={<HugeiconsIcon icon={ArrowUpRight01Icon} />}
                  onClick={openReleases}
                >
                  打开 Releases 页
                </GlassButton>
              </div>
            )}
          </div>
        )}

        <Field label="技术栈" hint="React 19 · Liquid Glass · Tauri 2">
          <span className="text-[12px] font-medium" style={{ color: 'var(--app-ink-3)' }}>
            数据契约与 doit 四端一致
          </span>
        </Field>
      </Section>
    </div>
  )
}