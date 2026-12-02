'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import styles from './HoverSurface.module.css'

/** Moves the item backdrop and clipped radial pointer glow without re-rendering list rows or grid cards. */
export default function HoverSurface({ children, className = '' }: { children: ReactNode; className?: string }) {
  const surface = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const highlight = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = surface.current
    const background = backdrop.current
    const glow = highlight.current
    if (!root || !background || !glow) return

    let pointer: { x: number; y: number; item: Element } | null = null
    let frame = 0
    let positioned = false
    let lastX = Number.NaN
    let lastY = Number.NaN
    let lastW = Number.NaN
    let lastH = Number.NaN

    const draw = () => {
      frame = 0
      if (!pointer || !pointer.item.isConnected) {
        pointer = null
        background.dataset.visible = 'false'
        glow.dataset.visible = 'false'
        return
      }

      const bounds = root.getBoundingClientRect()
      const item = pointer.item.getBoundingClientRect()
      const originX = bounds.left + root.clientLeft - root.scrollLeft
      const originY = bounds.top + root.clientTop - root.scrollTop
      const x = item.left - originX
      const y = item.top - originY
      const w = item.width
      const h = item.height

      if (!positioned) {
        background.dataset.instant = 'true'
        glow.dataset.instant = 'true'
      }

      if (x !== lastX || y !== lastY || w !== lastW || h !== lastH) {
        lastX = x
        lastY = y
        lastW = w
        lastH = h
        background.style.setProperty('--item-x', `${x}px`)
        background.style.setProperty('--item-y', `${y}px`)
        background.style.setProperty('--item-w', `${w}px`)
        background.style.setProperty('--item-h', `${h}px`)
      }

      glow.style.setProperty('--pointer-x', `${pointer.x - item.left}px`)
      glow.style.setProperty('--pointer-y', `${pointer.y - item.top}px`)

      if (!positioned) {
        background.getBoundingClientRect()
        glow.getBoundingClientRect()
        background.dataset.instant = 'false'
        glow.dataset.instant = 'false'
        positioned = true
      }

      background.dataset.visible = 'true'
      glow.dataset.visible = 'true'
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const item = event.target instanceof Element ? event.target.closest('[data-hover-item]') : null
      pointer = item && root.contains(item) ? { x: event.clientX, y: event.clientY, item } : null
      schedule()
    }

    const hide = () => {
      positioned = false
      if (!pointer && background.dataset.visible === 'false' && glow.dataset.visible === 'false') return
      pointer = null
      schedule()
    }

    root.addEventListener('pointermove', onPointerMove)
    root.addEventListener('pointerleave', hide)
    root.addEventListener('pointercancel', hide)
    window.addEventListener('scroll', hide, { capture: true, passive: true })
    window.addEventListener('blur', hide)
    const resize = new ResizeObserver(hide)
    resize.observe(root)

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      root.removeEventListener('pointermove', onPointerMove)
      root.removeEventListener('pointerleave', hide)
      root.removeEventListener('pointercancel', hide)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])

  return (
    <div ref={surface} className={`${styles.surface} ${className}`}>
      <div ref={backdrop} aria-hidden="true" data-hover-backdrop data-visible="false" className={styles.backdrop}>
        <div ref={highlight} data-hover-highlight data-visible="false" className={styles.highlight} />
      </div>
      {children}
    </div>
  )
}
