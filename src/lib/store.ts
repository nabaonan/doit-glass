import { useCallback, useSyncExternalStore } from 'react'

/**
 * 极轻量的外部 store：一个可订阅的值 + 一个 setter。
 * 用 useSyncExternalStore 接入 React 18+/19 的并发渲染，
 * 不引入 zustand 等额外依赖，语义与 Pinia 的 ref 接近。
 */
export interface Store<T> {
  get: () => T
  set: (next: T | ((prev: T) => T)) => void
  subscribe: (listener: () => void) => () => void
}

export function createStore<T>(initial: T, onChange?: (next: T, prev: T) => void): Store<T> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set(next) {
      const prev = state
      const value = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      if (Object.is(value, prev)) return
      state = value
      onChange?.(value, prev)
      for (const l of listeners) l()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** 订阅整个 store 值。 */
export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

/** 只订阅 store 的一个切片；selector 必须返回稳定引用（原始值或已缓存对象）。 */
export function useStoreSelector<T, S>(store: Store<T>, selector: (state: T) => S): S {
  const getSnapshot = useCallback(() => selector(store.get()), [store, selector])
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}