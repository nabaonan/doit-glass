import type { ReactNode } from 'react'
import { LiquidChrome } from '@/components/app/LiquidChrome'
import { useStore } from '@/lib/store'
import { settingsStore } from '@/stores/settings'

/**
 * 玻璃舞台：应用背景。
 *
 * 玻璃控件需要「有东西可折射」，所以背景由两层组成：
 *  1. LiquidChrome —— ReactBits 的液态金属动画（WebGL2），会缓慢流动，
 *     指针划过还会荡开一圈涟漪；
 *  2. 三个浮动光斑 —— 给玻璃提供宏大的色块折射。
 *
 * 没有网格：细网格会压过液态金属的流动感，也让整个界面显得像设计稿辅助线。
 * 这些都是普通 DOM 元素（组件库文档明确建议这么做），玻璃引擎会把它们画进折射贴图。
 */
export function GlassStage(): ReactNode {
  const { settings } = useStore(settingsStore)
  const dark = settings.theme === 'dark'

  return (
    <div className="glass-stage" aria-hidden>
      <LiquidChrome
        className="glass-chrome"
        color={dark ? '#bfe6f2' : '#ffffff'}
        speed={dark ? 0.16 : 0.2}
        amplitude={dark ? 0.32 : 0.26}
        frequencyX={2.4}
        frequencyY={2}
        detail={4}
        thickness={1.15}
        depth={0.85}
        roughness={dark ? 0.22 : 0.3}
        exposure={dark ? 1.05 : 0.95}
        interactive
        rippleStrength={0.8}
        rippleSize={1.1}
        tilt={0.8}
        lightMode={!dark}
      />
      <div className="glass-orb glass-orb--1" />
      <div className="glass-orb glass-orb--2" />
      <div className="glass-orb glass-orb--3" />
    </div>
  )
}
