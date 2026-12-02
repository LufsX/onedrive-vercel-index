'use client'

import { useTranslations } from '../ClientProviders'
import { uiButton, uiPanel } from '../uiStyles'

export default function DirectoryError({
  status,
  hasData = false,
  retrying,
  onRetry,
}: {
  status: number
  hasData?: boolean
  retrying: boolean
  onRetry: () => void
}) {
  const t = useTranslations()
  const reason =
    status === 0
      ? t('Check your connection and try again.')
      : status === 403
        ? t('You do not have permission to access this item.')
        : status === 429
          ? t('Too many requests. Please try again shortly.')
          : t('The service is temporarily unavailable. Please try again.')
  const containerClass = hasData
    ? 'flex flex-wrap items-center justify-between gap-2 rounded-b border-t border-gray-900/10 bg-white px-3 py-2 text-sm text-gray-700 shadow-xs dark:border-gray-500/30 dark:bg-gray-900 dark:text-gray-300 dark:shadow-none'
    : `${uiPanel} flex flex-wrap items-center justify-between gap-3 p-3`
  return (
    <div role="alert" className={containerClass}>
      <div className="min-w-0 space-y-0.5">
        <p className="leading-5 font-medium">
          {t(hasData ? 'Could not refresh. Your current files are still shown.' : 'Unable to load this content.')}
        </p>
        <p className="text-xs leading-4 text-gray-500 dark:text-gray-400">{reason}</p>
      </div>
      <button type="button" className={uiButton} disabled={retrying} onClick={onRetry}>
        {t(retrying ? 'Retrying...' : 'Retry')}
      </button>
    </div>
  )
}
