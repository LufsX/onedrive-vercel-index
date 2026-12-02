'use client'

import React from 'react'

export function PreviewContainer({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div className="min-h-36 rounded bg-white p-3 shadow-xs dark:bg-gray-900 dark:text-white">{children}</div>
}

export function DownloadBtnContainer({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="sticky right-0 bottom-[env(safe-area-inset-bottom)] left-0 z-10 rounded border-t border-gray-900/10 bg-white/80 p-2 shadow-xs backdrop-blur-md dark:border-gray-500/30 dark:bg-gray-900">
      {children}
    </div>
  )
}
