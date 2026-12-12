import type { AppSettings, Priority, WebDavConfig } from '@/domain/types'

/** 优先级：0 不设 / 1 低 / 2 普通 / 3 高 / 4 紧急 —— 与手机端 doit-apk 完全一致。 */
export const PRIORITY_META: Array<{ value: Priority; label: string; varName: string; color: string }> = [
  { value: 0, label: '不设', varName: 'none', color: '' },
  { value: 1, label: '低', varName: 'low', color: '#4FBF9E' },
  { value: 2, label: '普通', varName: 'normal', color: '#4A86D6' },
  { value: 3, label: '高', varName: 'high', color: '#E08A34' },
  { value: 4, label: '紧急', varName: 'urgent', color: '#DE5B55' },
]

/** 展示顺序：从高到低，最后是「不设」（与手机端选择器一致）。 */
export const PRIORITY_OPTIONS = [
  ...PRIORITY_META.filter((m) => m.value !== 0).sort((a, b) => b.value - a.value),
  PRIORITY_META[0],
]

export function priorityColor(value: Priority): string {
  return PRIORITY_META[value]?.color ?? ''
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  skin: 'mint',
  sortByPriority: false,
  webdav: {
    enabled: false,
    url: '',
    username: '',
    passwordRef: null,
    rootPath: null,
  } satisfies WebDavConfig,
}

/**
 * 分类内置色板 —— 与手机端 Color.kt PaletteColors、桌面端 tokens.ts、gpui/tui 严格一致，
 * 四端必须同步修改，否则同一分类在两端颜色不同。统一带 # 的 #RRGGBB。
 */
export const CATEGORY_SWATCHES = [
  { name: '薄荷绿', value: '#34C7A8' },
  { name: '晴空蓝', value: '#5AA9E6' },
  { name: '暖阳橙', value: '#F2A65A' },
  { name: '薰衣草紫', value: '#A78BFA' },
  { name: '青碧色', value: '#22B8CF' },
  { name: '珊瑚粉', value: '#F08A8A' },
  { name: '嫩芽绿', value: '#AACB5E' },
  { name: '雾霭蓝', value: '#7C96B0' },
] as const

export const SETTINGS_STORAGE_KEY = 'doit-glass-settings-v2'
export const SNAPSHOT_STORAGE_KEY = 'doit-glass-snapshot-v2'

/** 本应用的设备标识：写入快照 deviceId，与其它三端区分。 */
export const DEVICE_ID = 'doit-glass'