import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GlassPopupAnchor, GlassPopupContext } from '@/components/liquid-glass/glass-popup'

/**
 * 右键菜单的玻璃锚点。
 *
 * 组件库的菜单是「按钮的玻璃长成菜单」（`opening: 'grow'`），右键没有按钮，
 * 所以给菜单一块 22px 的玻璃方块，摆在指针处 —— 玻璃从它长成菜单。
 * 挂在 body 上，避免被面板的 `backdrop-filter` 变成局部定位。
 *
 * **首次右键后保持挂载，不再卸载**：玻璃引擎的全局指针监听持有锚点 canvas
 * 的引用，卸载后会抛 `TypeError: Cannot set properties of null (setting 'nowX')`。
 * 菜单关闭时把锚点移出屏幕并隐藏 —— 引用不断、引擎照常工作，页面无视觉残留。
 * 这样每个容器最多常驻一块小 canvas（且只有右键过的容器才有）。
 *
 * 用法：
 *   <GlassMenu onOpenChangeComplete={(open) => { if (!open) setPos(null) }}>
 *     <MenuContextTrigger onContextMenu={(e) => setPos({ x: e.clientX, y: e.clientY })}>…</MenuContextTrigger>
 *     <ContextGlassAnchor pos={pos} />
 *     <GlassMenuContent>…</GlassMenuContent>
 *   </GlassMenu>
 */
export function ContextGlassAnchor({ pos }: { pos: { x: number; y: number } | null }): React.ReactNode {
  const popup = useContext(GlassPopupContext)
  const ref = useRef<HTMLSpanElement>(null)
  const [mounted, setMounted] = useState(false)

  // 第一次拿到位置才挂载；之后永久保留，仅切换位置与可见性
  useEffect(() => {
    if (pos) setMounted(true)
  }, [pos])

  useEffect(() => {
    const el = ref.current
    if (!el || !mounted) return
    if (pos) {
      // 22px 方块以指针为中心
      el.style.left = `${pos.x - 11}px`
      el.style.top = `${pos.y - 11}px`
      el.style.visibility = 'visible'
    } else {
      el.style.left = '-9999px'
      el.style.top = '-9999px'
      el.style.visibility = 'hidden'
    }
  }, [pos, mounted])

  if (!popup || !mounted) return null
  return createPortal(
    <span ref={ref} className="ctx-anchor" aria-hidden>
      <GlassPopupAnchor popup={popup} />
    </span>,
    document.body,
  )
}
