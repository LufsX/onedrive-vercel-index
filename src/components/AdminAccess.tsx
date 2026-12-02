'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useClientConfig } from './ClientConfigProvider'
import FeatureBoundary from './FeatureBoundary'
import useAdminSession from '../utils/useAdminSession'

const AdminLoginDialog = dynamic(() => import('./AdminLoginDialog'), { ssr: false })
const NavbarLogoutDialog = dynamic(() => import('./NavbarLogoutDialog'), { ssr: false })

export default function AdminAccess({ children }: { children: ReactNode }) {
  const { siteConfig } = useClientConfig()
  const admin = useAdminSession()
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginMounted, setLoginMounted] = useState(false)

  const [tokenPresent, setTokenPresent] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [logoutMounted, setLogoutMounted] = useState(false)
  const press = useRef<{
    timer?: ReturnType<typeof setTimeout>
    x: number
    y: number
    startedAt?: number
    suppressClick: boolean
  }>({
    x: 0,
    y: 0,
    suppressClick: false,
  })
  const cancelPress = () => {
    press.current.startedAt = undefined
  }
  useEffect(() => {
    const gesture = press.current
    return () => clearTimeout(gesture.timer)
  }, [])

  const openAccess = () => {
    if (admin.busy) return
    if (admin.status === 'authenticated') {
      setLogoutMounted(true)
      setIsOpen(true)
    } else {
      setLoginMounted(true)
      setLoginOpen(true)
    }
  }

  useEffect(() => {
    const storedToken = () => {
      for (const r of siteConfig.protectedRoutes) {
        if (localStorage.hasOwnProperty(r)) {
          return true
        }
      }
      return false
    }
    const update = () => setTokenPresent(storedToken())
    update()
    window.addEventListener('storage', update)
    window.addEventListener('local-storage', update)
    return () => {
      window.removeEventListener('storage', update)
      window.removeEventListener('local-storage', update)
    }
  }, [siteConfig.protectedRoutes])

  return (
    <>
      <span
        className="flex min-w-0 select-none"
        style={{ WebkitTouchCallout: 'none' }}
        onPointerDown={event => {
          clearTimeout(press.current.timer)
          cancelPress()
          press.current.suppressClick = false
          if (event.button !== 0 || event.isPrimary === false) return
          press.current.x = event.clientX
          press.current.y = event.clientY
          press.current.startedAt = performance.now()
        }}
        onPointerUp={() => {
          const held = press.current.startedAt !== undefined && performance.now() - press.current.startedAt >= 800
          cancelPress()
          if (held) {
            press.current.suppressClick = true
            press.current.timer = setTimeout(openAccess, 0)
          }
        }}
        onPointerMove={event => {
          if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress()
        }}
        onPointerCancel={cancelPress}
        onPointerLeave={cancelPress}
        onBlur={cancelPress}
        onTouchEnd={event => {
          if (press.current.suppressClick) event.preventDefault()
        }}
        onContextMenu={event => {
          if (press.current.startedAt !== undefined || press.current.suppressClick) event.preventDefault()
        }}
        onClickCapture={event => {
          if (!press.current.suppressClick) return
          event.preventDefault()
          event.stopPropagation()
          press.current.suppressClick = false
        }}
        onKeyDown={event => {
          press.current.suppressClick = false
          if (event.key !== 'Enter' || !event.shiftKey || event.repeat) return
          event.preventDefault()
          openAccess()
        }}
      >
        {children}
      </span>
      {loginMounted && (
        <FeatureBoundary onDismiss={() => setLoginOpen(false)}>
          <AdminLoginDialog
            open={loginOpen}
            onClose={() => setLoginOpen(false)}
            tokenPresent={tokenPresent}
            onOpenLogout={() => {
              setLoginOpen(false)
              setLogoutMounted(true)
              setIsOpen(true)
            }}
          />
        </FeatureBoundary>
      )}
      {logoutMounted && (
        <FeatureBoundary onDismiss={() => setIsOpen(false)}>
          <NavbarLogoutDialog open={isOpen} onClose={() => setIsOpen(false)} tokenPresent={tokenPresent} />
        </FeatureBoundary>
      )}
    </>
  )
}
