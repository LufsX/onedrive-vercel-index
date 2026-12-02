'use client'

import { useId, useRef, useState } from 'react'
import Link from 'next/link'

import { useTranslations } from './ClientProviders'
import AppDialog from './AppDialog'
import { LoadingIcon } from './Loading'
import { uiButton, uiFieldLabel, uiInput, uiPrimaryButton } from './uiStyles'
import useAdminSession from '../utils/useAdminSession'
import { adminErrorText, getAdminErrorMessage } from '../utils/adminErrors'

export default function AdminLoginDialog({
  open,
  onClose,
  tokenPresent,
  onOpenLogout,
}: {
  open: boolean
  onClose: () => void
  tokenPresent: boolean
  onOpenLogout: () => void
}) {
  const admin = useAdminSession()
  const t = useTranslations()
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const loginFormId = useId()
  const passwordRef = useRef<HTMLInputElement>(null)

  const closeLogin = () => {
    if (admin.busy) return
    onClose()
  }

  const login = async (event: React.FormEvent) => {
    event.preventDefault()
    if (admin.busy || admin.status !== 'anonymous') return
    setLoginError('')
    try {
      await admin.login(password)
      onClose()
    } catch (failure) {
      setLoginError(getAdminErrorMessage(failure))
    }
  }

  return (
    <AppDialog
      open={open}
      onClose={closeLogin}
      title={t(admin.status === 'uninitialized' ? 'Set up administrator' : 'Administrator login')}
      size="sm"
      initialFocus={passwordRef}
      closeDisabled={admin.busy}
      afterLeave={() => {
        setPassword('')
        setLoginError('')
      }}
      footer={
        <>
          {tokenPresent && (
            <button type="button" disabled={admin.busy} className={`${uiButton} mr-auto`} onClick={onOpenLogout}>
              {t('Folder authorization')}
            </button>
          )}
          <button type="button" disabled={admin.busy} onClick={closeLogin} className={uiButton}>
            {t('Cancel')}
          </button>
          {admin.status === 'anonymous' && (
            <button type="submit" form={loginFormId} disabled={admin.busy} className={uiPrimaryButton}>
              {admin.busy && <LoadingIcon size="sm" />}
              {t(admin.busy ? 'Loading...' : 'Login')}
            </button>
          )}
        </>
      }
    >
      {admin.status === 'uninitialized' ? (
        <Link href="/onedrive-vercel-index-oauth/step-0" className={uiPrimaryButton}>
          {t('Set up administrator')}
        </Link>
      ) : admin.status === 'error' ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-red-500 dark:text-red-400">
            {t('Unable to check administrator session.')}
          </p>
          <button type="button" disabled={admin.busy} className={uiButton} onClick={() => void admin.refresh()}>
            {t('Retry')}
          </button>
        </div>
      ) : admin.status === 'loading' ? (
        <div role="status" className="flex items-center gap-2">
          <LoadingIcon size="sm" />
          {t('Loading...')}
        </div>
      ) : (
        <form id={loginFormId} onSubmit={login} className="space-y-3" aria-busy={admin.busy}>
          <label className={uiFieldLabel}>
            {t('Enter Password')}
            <input
              ref={passwordRef}
              type="password"
              autoComplete="current-password"
              required
              disabled={admin.busy}
              value={password}
              placeholder="************"
              onChange={e => setPassword(e.target.value)}
              className={`${uiInput} mt-1 w-full font-mono`}
            />
          </label>
          {loginError && (
            <p role="alert" className="text-sm text-red-500 dark:text-red-400">
              {adminErrorText(t, loginError)}
            </p>
          )}
        </form>
      )}
    </AppDialog>
  )
}
