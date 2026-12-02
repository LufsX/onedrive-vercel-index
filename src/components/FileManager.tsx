'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { FolderPlus, Trash2 } from 'lucide-react'

import FeatureBoundary from './FeatureBoundary'
import { useTranslations } from './ClientProviders'
import { uiIconButton, uiRowIconButton } from './uiStyles'
import useAdminSession from '../utils/useAdminSession'

const FileManagerDialog = dynamic(() => import('./FileManagerDialog'), { ssr: false })

export type FileManagerCandidate = { id: string; name: string; size: number; eTag?: string; remoteItem?: unknown }

export const canDeleteFile = (item: FileManagerCandidate) =>
  item.remoteItem === undefined && item.name.toLowerCase() !== '.password'

type Manager = {
  available: boolean
  busy: boolean
  create: () => void
  deleteFile: (item: FileManagerCandidate) => void
}

const Context = createContext<Manager | null>(null)
export const useFileManager = () => useContext(Context)

export function FileManagerProvider({
  path,
  onRefresh,
  children,
}: {
  path: string
  onRefresh: (removedId?: string) => Promise<unknown>
  children: ReactNode
}) {
  const admin = useAdminSession()
  const [dialogMounted, setDialogMounted] = useState(false)
  const [working, setWorking] = useState(false)
  const [request, setRequest] = useState<{
    id: number
    open: boolean
    mode: 'create' | 'delete'
    candidate: FileManagerCandidate | null
  }>({
    id: 0,
    open: false,
    mode: 'create',
    candidate: null,
  })

  const available = admin.status === 'authenticated'
  const busy = admin.busy || admin.uploading || working

  const close = useCallback(() => {
    setRequest(prev => (prev.open ? { ...prev, open: false } : prev))
  }, [])

  const openFor = useCallback(
    (target?: FileManagerCandidate) => {
      if (admin.status !== 'authenticated' || admin.busy || admin.uploading || working) return
      setDialogMounted(true)
      setRequest(prev => ({
        id: prev.id + 1,
        open: true,
        mode: target ? 'delete' : 'create',
        candidate: target ?? null,
      }))
    },
    [admin.status, admin.busy, admin.uploading, working],
  )

  const value = useMemo<Manager>(
    () => ({
      available,
      busy,
      create: () => openFor(),
      deleteFile: item => openFor(item),
    }),
    [available, busy, openFor],
  )

  return (
    <Context.Provider value={value}>
      {children}
      {dialogMounted && (
        <FeatureBoundary onDismiss={close}>
          <FileManagerDialog
            requestId={request.id}
            open={request.open}
            mode={request.mode}
            candidate={request.candidate}
            path={path}
            onClose={close}
            onRefresh={onRefresh}
            onWorkingChange={setWorking}
          />
        </FeatureBoundary>
      )}
    </Context.Provider>
  )
}

export function CreateFolderButton() {
  const manager = useFileManager()
  const t = useTranslations()
  if (!manager?.available) return null
  return (
    <button
      type="button"
      className={uiIconButton}
      title={t('New folder')}
      aria-label={t('New folder')}
      disabled={manager.busy}
      onClick={manager.create}
    >
      <FolderPlus className="h-3.5 w-3.5" />
    </button>
  )
}

export function FileDeleteButton({ item }: { item: FileManagerCandidate }) {
  const manager = useFileManager()
  const t = useTranslations()
  if (!manager?.available || !canDeleteFile(item)) return null
  return (
    <button
      type="button"
      className={`${uiRowIconButton} hover:text-red-500 dark:hover:text-red-400`}
      disabled={manager.busy}
      title={t('Delete file')}
      aria-label={`${t('Delete file')}: ${item.name}`}
      onClick={() => manager.deleteFile(item)}
    >
      <Trash2 className="h-4 w-4" />
    </button>
  )
}
