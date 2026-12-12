import { invoke } from '@tauri-apps/api/core'
import { appError, parseTauriError } from '@/domain/errors'
import { emptySnapshot } from '@/domain/snapshot'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, SNAPSHOT_STORAGE_KEY } from '@/constants'
import type { AppSettings, Result, SnapshotV2, SyncStateDto, WebDavConfig } from '@/domain/types'

/** 任何持久化对象都不得出现这些键；Rust 侧 config::save 会再次做白名单剔除。 */
export const SENSITIVE_KEYS = ['password', 'pass', 'token', 'secret', 'webdavPassword'] as const

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function stripSensitive<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripSensitive) as T
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if ((SENSITIVE_KEYS as readonly string[]).includes(k)) continue
    out[k] = stripSensitive(v)
  }
  return out as T
}

function readJSON<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(key, JSON.stringify(stripSensitive(value)))
}

function localSettings(): AppSettings {
  const stored = readJSON<Partial<AppSettings>>(SETTINGS_STORAGE_KEY, {})
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    webdav: { ...DEFAULT_SETTINGS.webdav, ...(stored.webdav ?? {}) },
  }
}

/**
 * 非 Tauri 环境（vite dev / 浏览器预览）的降级实现：
 * 数据落 localStorage，密码永不留存，同步与更新检查返回空实现。
 */
async function browserFallback<T>(cmd: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  const now = Date.now()
  switch (cmd) {
    case 'load_snapshot': {
      const existing = readJSON<SnapshotV2 | null>(SNAPSHOT_STORAGE_KEY, null)
      return { ok: true, value: (existing ?? emptySnapshot('doit-glass-web', now)) as T }
    }
    case 'save_snapshot': {
      const snapshot = args.snapshot as SnapshotV2
      writeJSON(SNAPSHOT_STORAGE_KEY, snapshot)
      return { ok: true, value: { revision: snapshot.revision } as T }
    }
    case 'load_settings':
      return { ok: true, value: localSettings() as T }
    case 'save_settings': {
      writeJSON(SETTINGS_STORAGE_KEY, stripSensitive(args.settings as AppSettings))
      return { ok: true, value: undefined as T }
    }
    case 'get_webdav_config':
      return { ok: true, value: stripSensitive(localSettings().webdav) as T }
    case 'set_webdav_config': {
      const config = stripSensitive(args.config as WebDavConfig)
      const current = localSettings()
      writeJSON(SETTINGS_STORAGE_KEY, { ...current, webdav: config })
      return { ok: true, value: undefined as T }
    }
    case 'clear_webdav_secret': {
      const current = localSettings()
      writeJSON(SETTINGS_STORAGE_KEY, {
        ...current,
        webdav: { ...current.webdav, passwordRef: null },
      })
      return { ok: true, value: undefined as T }
    }
    case 'get_sync_state':
      return { ok: true, value: { kind: 'off', lastSyncAt: null, revision: 0, error: null } as T }
    case 'sync_now':
      return { ok: false, error: appError('E_UNKNOWN', '浏览器预览不支持 WebDAV 同步，请使用 Tauri 桌面端') }
    case 'test_webdav':
      return { ok: false, error: appError('E_UNKNOWN', '浏览器预览不支持 WebDAV 连接测试') }
    case 'open_external': {
      const url = String(args.url ?? '')
      if (!/^https:\/\//.test(url)) return { ok: false, error: appError('E_PERMISSION', '仅允许 https 外链') }
      if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener')
      return { ok: true, value: undefined as T }
    }
    case 'app_metadata':
      return {
        ok: true,
        value: { version: '0.1.0', platform: 'browser-dev', webview: navigator.userAgent } as T,
      }
    case 'get_autostart':
      return { ok: true, value: { enabled: false } as T }
    case 'set_autostart':
      return { ok: true, value: undefined as T }
    case 'check_update':
      return { ok: true, value: { available: false } as T }
    default:
      return { ok: false, error: appError('E_UNKNOWN', `未实现的 IPC 命令：${cmd}`) }
  }
}

/** 统一 IPC 封装：Result 语义 + 错误码映射 + 非 Tauri 自动降级。 */
export async function invokeCommand<T>(cmd: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  if (!isTauri()) return browserFallback<T>(cmd, args)
  try {
    const value = await invoke<T>(cmd, args)
    return { ok: true, value }
  } catch (raw) {
    return { ok: false, error: parseTauriError(raw) }
  }
}

export interface TestWebDavResult {
  ok: boolean
  rootPath: string
  latencyMs: number
}

export interface SyncStatePayload extends SyncStateDto {
  remote?: SnapshotV2
}