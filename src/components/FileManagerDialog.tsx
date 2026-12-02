'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'

import AppDialog from './AppDialog'
import { LoadingIcon } from './Loading'
import { useTranslations } from './ClientProviders'
import { uiButton, uiDangerButton, uiFieldLabel, uiInput, uiPrimaryButton } from './uiStyles'
import useAdminSession, { beginAdminUpload, endAdminUpload } from '../utils/useAdminSession'
import {
  createManagedFolder,
  deleteManagedFile,
  inspectManagedItem,
  ManagementError,
  type ManagedItem,
} from '../utils/driveManagement'
import { humanFileSize } from '../utils/fileDetails'
import type { FileManagerCandidate } from './FileManager'

const refreshCodes = new Set([
  'write_uncertain',
  'item_changed',
  'item_not_found',
  'outside_share',
  'protected_item',
  'unsupported_item',
])
const validETag = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 1024 && /^"[\x21\x23-\x7e]+"$/.test(value)

export default function FileManagerDialog({
  requestId,
  open,
  mode,
  candidate,
  path,
  onClose,
  onRefresh,
  onWorkingChange,
}: {
  requestId: number
  open: boolean
  mode: 'create' | 'delete'
  candidate: FileManagerCandidate | null
  path: string
  onClose: () => void
  onRefresh: (removedId?: string) => Promise<unknown>
  onWorkingChange: (working: boolean) => void
}) {
  const t = useTranslations()
  // Failure codes stay in one place; every entry is a literal so the extractor sees it.
  const errorText: Record<string, string> = {
    invalid_name: t('Invalid file or folder name.'),
    invalid_request: t('Could not verify the file. Refresh the folder and try again.'),
    unauthorized: t('Your administrator session has expired. Log in again.'),
    auth_unavailable: t('File management is unavailable. Try again.'),
    outside_share: t('This item is outside the shared folder.'),
    protected_item: t('This item is protected.'),
    item_changed: t('This file changed. Refresh the folder and confirm again.'),
    item_not_found: t('Could not verify the file. Refresh the folder and try again.'),
    unsupported_item: t('This operation is only available for regular files.'),
    conflict: t('A file or folder with this name already exists.'),
    write_uncertain: t('The result is uncertain. Refresh the folder before trying again.'),
    rate_limited: t('Too many file operations. Try again later.'),
  }
  const admin = useAdminSession()
  const refreshAdmin = admin.refresh
  const formId = useId()
  const directory = path.split('/').map(decodeURIComponent).join('/')

  const [nameState, setNameState] = useState<{ requestId: number; value: string }>({ requestId, value: '' })
  const [inspectState, setInspectState] = useState<{
    requestId: number
    snapshot: ManagedItem | null
    error: string | null
  } | null>(null)
  const [actionError, setActionError] = useState<{ requestId: number; code: string | null }>({
    requestId,
    code: null,
  })
  const [invalidatedRequestId, setInvalidatedRequestId] = useState<number | null>(null)
  const [working, setWorking] = useState(false)

  const controller = useRef<AbortController | null>(null)
  const lockOwner = useRef<AbortController | null>(null)
  const mounted = useRef(false)

  const inlineSnapshot = useMemo<ManagedItem | null>(() => {
    if (mode !== 'delete' || !candidate) return null
    if (!validETag(candidate.eTag) || !Number.isSafeInteger(candidate.size) || candidate.size < 0) return null
    const itemPath = (directory === '/' ? '' : directory) + '/' + candidate.name
    // The server revalidates this displayed snapshot immediately before its conditional DELETE.
    return {
      id: candidate.id,
      name: candidate.name,
      path: itemPath,
      eTag: candidate.eTag,
      size: candidate.size,
      kind: 'file',
    }
  }, [candidate, directory, mode])

  const hasInspectSlot = mode === 'delete' && Boolean(candidate) && !inlineSnapshot
  const needsInspect = open && hasInspectSlot
  const loading = needsInspect && inspectState?.requestId !== requestId
  const snapshot =
    invalidatedRequestId === requestId
      ? null
      : (inlineSnapshot ?? (inspectState?.requestId === requestId ? inspectState.snapshot : null))
  const error =
    actionError.requestId === requestId
      ? actionError.code
      : inspectState?.requestId === requestId
        ? inspectState.error
        : null
  const name = nameState.requestId === requestId ? nameState.value : ''

  const available = admin.status === 'authenticated'
  const busy = admin.busy || admin.uploading || working
  const mustRefresh = error !== null && refreshCodes.has(error)

  const updateWorking = useCallback(
    (next: boolean) => {
      setWorking(next)
      onWorkingChange(next)
    },
    [onWorkingChange],
  )

  const release = useCallback((owner: AbortController) => {
    if (lockOwner.current !== owner) return
    lockOwner.current = null
    endAdminUpload()
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      controller.current?.abort()
      if (lockOwner.current) release(lockOwner.current)
      onWorkingChange(false)
    }
  }, [onWorkingChange, release])

  useEffect(() => {
    if (!needsInspect || !candidate) return
    const itemPath = (directory === '/' ? '' : directory) + '/' + candidate.name
    const current = new AbortController()
    controller.current = current
    void inspectManagedItem(itemPath, candidate.id, current.signal)
      .then(item => {
        if (!mounted.current || controller.current !== current || current.signal.aborted) return
        if (item.kind !== 'file') throw new ManagementError('unsupported_item')
        setInspectState({ requestId, snapshot: item, error: null })
      })
      .catch(cause => {
        if (mounted.current && controller.current === current && !current.signal.aborted) {
          const code = cause instanceof ManagementError ? cause.code : 'upstream_unavailable'
          setInspectState({ requestId, snapshot: null, error: code })
          if (code === 'unauthorized') void refreshAdmin()
        }
      })
    return () => {
      current.abort()
    }
  }, [candidate, directory, needsInspect, refreshAdmin, requestId])

  useEffect(() => {
    if (!working) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [working])

  const close = () => {
    if (working) return
    controller.current?.abort()
    onClose()
  }

  async function perform() {
    if (!open || working || loading || mustRefresh || !available || (mode === 'delete' && !snapshot)) return
    if (!beginAdminUpload()) {
      setActionError({ requestId, code: 'auth_unavailable' })
      return
    }
    const current = new AbortController()
    controller.current = current
    lockOwner.current = current
    updateWorking(true)
    setActionError({ requestId, code: null })
    try {
      if (mode === 'create') await createManagedFolder(directory, name, current.signal)
      else await deleteManagedFile(snapshot!, current.signal)
      if (!mounted.current || controller.current !== current) return
      onClose()
      toast.success(t(mode === 'create' ? 'Folder created.' : 'File deleted.'))
      void onRefresh(mode === 'delete' ? snapshot!.id : undefined).catch(() => {
        if (mounted.current) toast.error(t('Operation finished, but the folder could not be refreshed.'))
      })
    } catch (cause) {
      if (mounted.current && controller.current === current) {
        const code = cause instanceof ManagementError ? cause.code : 'write_uncertain'
        setActionError({ requestId, code })
        if (code === 'unauthorized') void refreshAdmin()
        if (refreshCodes.has(code)) setInvalidatedRequestId(requestId)
      }
    } finally {
      release(current)
      if (mounted.current && controller.current === current) updateWorking(false)
    }
  }

  async function refreshAndClose() {
    if (working) return
    try {
      await onRefresh()
      close()
    } catch {
      toast.error(t('File management is unavailable. Try again.'))
    }
  }

  return (
    <AppDialog
      open={open}
      onClose={close}
      title={t(mode === 'create' ? 'New folder' : 'Delete file')}
      size="md"
      closeDisabled={working}
      afterLeave={() => {
        setInspectState(null)
        setNameState({ requestId, value: '' })
        setActionError({ requestId, code: null })
      }}
      footer={
        <>
          {mustRefresh && (
            <button type="button" className={uiButton} onClick={() => void refreshAndClose()}>
              {t('Refresh folder')}
            </button>
          )}
          <button type="button" className={uiButton} onClick={close} disabled={working}>
            {t('Cancel')}
          </button>
          <button
            type="submit"
            form={formId}
            className={mode === 'delete' ? uiDangerButton : uiPrimaryButton}
            disabled={!available || busy || loading || mustRefresh || (mode === 'create' ? !name.trim() : !snapshot)}
          >
            {working && <LoadingIcon size="sm" />}
            {t(mode === 'create' ? 'Create folder' : 'Delete')}
          </button>
        </>
      }
    >
      <form
        id={formId}
        className="space-y-3"
        aria-busy={working || loading}
        onSubmit={event => {
          event.preventDefault()
          void perform()
        }}
      >
        <p className="text-xs [overflow-wrap:anywhere] text-gray-500 dark:text-gray-400">
          {t('Destination')}: <span className="font-mono">{directory}</span>
        </p>
        {mode === 'create' ? (
          <label className={uiFieldLabel}>
            {t('Folder name')}
            <input
              autoFocus
              type="text"
              value={name}
              maxLength={255}
              disabled={working || mustRefresh}
              className={`${uiInput} mt-1`}
              onChange={event => {
                setNameState({ requestId, value: event.target.value })
                if (!mustRefresh) setActionError({ requestId, code: null })
              }}
            />
          </label>
        ) : (
          <>
            <div className="rounded border border-gray-400/30 bg-gray-50 px-3 py-2 dark:bg-gray-800/40">
              <p className="font-medium [overflow-wrap:anywhere] text-gray-900 dark:text-gray-100">
                {snapshot?.name ?? candidate?.name}
              </p>
              <p className="mt-1 font-mono text-xs text-gray-500 tabular-nums dark:text-gray-400">
                {humanFileSize(snapshot?.size ?? candidate?.size ?? 0)}
              </p>
            </div>
            {hasInspectSlot && (
              <p
                role="status"
                aria-live="polite"
                className="flex h-5 items-center gap-2 text-xs leading-5 text-gray-500 dark:text-gray-400"
              >
                {loading && (
                  <>
                    <LoadingIcon size="sm" className="shrink-0" />
                    <span className="truncate">{t('Loading file details...')}</span>
                  </>
                )}
              </p>
            )}
            <p className="text-sm">{t('The file will be moved to the OneDrive recycle bin.')}</p>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-500 dark:text-red-400">
            {errorText[error] ?? t('Could not complete the operation.')}
          </p>
        )}
      </form>
    </AppDialog>
  )
}
