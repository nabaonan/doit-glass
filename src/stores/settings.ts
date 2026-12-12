import { createStore } from '@/lib/store'
import { DEFAULT_SETTINGS } from '@/constants'
import { invokeCommand } from '@/services/ipc'
import type { AppSettings, ThemeName, WebDavConfig } from '@/domain/types'

export interface SettingsState {
  settings: AppSettings
  /** 仅内存：密码绝不写入任何持久化对象，也不写入日志。 */
  webdavPassword: string
  keyringAvailable: boolean
  loaded: boolean
}

export const settingsStore = createStore<SettingsState>({
  settings: structuredClone(DEFAULT_SETTINGS),
  webdavPassword: '',
  keyringAvailable: true,
  loaded: false,
})

function mergeSettings(base: AppSettings, patch: Partial<AppSettings>): AppSettings {
  return {
    ...base,
    ...patch,
    webdav: { ...base.webdav, ...(patch.webdav ?? {}) },
  }
}

function applyThemeVars(settings: AppSettings): void {
  if (typeof document === 'undefined') return
  // 「完成动画皮肤」设置项已移除（原先的 data-skin 没有任何 CSS 消费），
  // 旧 settings.json 里的 skin 字段继续保留读入以兼容既有配置。
  for (const el of [document.documentElement, document.body]) {
    el.setAttribute('data-theme', settings.theme)
  }
  // 浅色 / 深色标记也给 Tailwind 的 dark: 变体用（class 策略）
  document.documentElement.classList.toggle('dark', settings.theme === 'dark')
}

export const settingsActions = {
  async load(): Promise<void> {
    const result = await invokeCommand<AppSettings>('load_settings')
    const settings = result.ok
      ? mergeSettings(DEFAULT_SETTINGS, result.value ?? {})
      : structuredClone(DEFAULT_SETTINGS)
    applyThemeVars(settings)
    settingsStore.set((s) => ({ ...s, settings, loaded: true }))
  },

  async patch(partial: Partial<AppSettings>): Promise<void> {
    const next = mergeSettings(settingsStore.get().settings, partial)
    applyThemeVars(next)
    settingsStore.set((s) => ({ ...s, settings: next }))
    await invokeCommand('save_settings', { settings: next })
  },

  setTheme(theme: ThemeName): Promise<void> {
    return settingsActions.patch({ theme })
  },

  /** 凭据只经 IPC 传给 Rust 写系统钥匙串；配置里只保存 passwordRef。 */
  async saveWebdav(config: WebDavConfig, password: string): Promise<void> {
    const current = settingsStore.get().settings
    const next: WebDavConfig = {
      ...config,
      passwordRef: password ? `doit-glass-webdav:${config.username || 'default'}` : config.passwordRef,
    }
    const result = await invokeCommand('set_webdav_config', {
      config: next,
      password: password || undefined,
    })
    const settings = { ...current, webdav: next }
    settingsStore.set((s) => ({
      ...s,
      settings,
      webdavPassword: password,
      keyringAvailable: result.ok,
    }))
    await invokeCommand('save_settings', { settings })
  },

  async clearWebdavSecret(): Promise<void> {
    await invokeCommand('clear_webdav_secret')
    const settings = {
      ...settingsStore.get().settings,
      webdav: { ...settingsStore.get().settings.webdav, passwordRef: null },
    }
    settingsStore.set((s) => ({ ...s, settings, webdavPassword: '' }))
    await invokeCommand('save_settings', { settings })
  },
}