'use client'

import { useClientConfig } from './ClientConfigProvider'

import type { OdFolderChildren } from '../types'

import Link from 'next/link'
import { FC, memo, useSyncExternalStore } from 'react'
import { CircleArrowDown, Copy } from 'lucide-react'
import { useTranslations } from './ClientProviders'
import { LoadingIcon } from './Loading'

import { getBaseUrl } from '../utils/getBaseUrl'
import { humanFileSize, formatModifiedDateTime } from '../utils/fileDetails'
import useCopyLink from '../utils/useCopyLink'

import { Downloading, Checkbox, ChildIcon, ChildName } from './folder/ListingItems'
import HoverSurface from './HoverSurface'
import { uiRowIconButton } from './uiStyles'
import { FileDeleteButton } from './FileManager'
import DirectoryBody, { Skeleton } from './folder/DirectoryBody'
import FileItemMenu from './folder/FileItemMenu'
import { rawFileUrl } from '../utils/rawFileUrl'

/**
 * The name/date/size block and the right hand action block use fixed widths, so
 * the header and every row line up and the action icons can never overflow the
 * card on narrow screens. Below `md` only the name is shown.
 */
// Shared by the header and every row so the columns line up exactly.
const rowShell = 'flex min-w-0 items-center gap-3 px-3'
const nameArea = 'flex min-w-0 flex-1 items-center gap-2'
const dateWidth = 'hidden w-44 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap md:block'
const sizeWidth = 'hidden w-20 shrink-0 truncate md:block'
const dateCell = `${dateWidth} font-mono text-sm leading-5 text-gray-700 tabular-nums dark:text-gray-500`
const sizeCell = `${sizeWidth} font-mono text-sm leading-5 text-gray-700 tabular-nums dark:text-gray-500`
const rightCell = 'hidden shrink-0 items-center justify-end gap-0.5 pr-2 md:flex md:w-[100px]'
// Same control as the header and the grid card, so every row icon looks alike.
const actionButton = uiRowIconButton
const rowAction = uiRowIconButton

const FileListItem: FC<{ fileContent: OdFolderChildren }> = memo(function FileListItem({ fileContent: c }) {
  const { datetimeFormat } = useClientConfig().siteConfig
  return (
    <div className={`${rowShell} py-2.5`}>
      <div className={nameArea} title={c.name}>
        <div className="flex h-5 w-5 shrink-0 items-center justify-center text-sm leading-5">
          <ChildIcon child={c} />
        </div>
        <ChildName name={c.name} folder={Boolean(c.folder)} />
      </div>
      <div className={dateCell}>{formatModifiedDateTime(c.lastModifiedDateTime, datetimeFormat)}</div>
      <div className={sizeCell}>{humanFileSize(c.size)}</div>
    </div>
  )
})

const compactQuery = '(width < 48rem)'
const isCompact = () => window.matchMedia(compactQuery).matches
const serverCompact = () => false
const subscribeCompact = (notify: () => void) => {
  const media = window.matchMedia(compactQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

const FolderListRow = memo(function FolderListRow({
  child: c,
  path,
  compact,
  selected,
  generating,
  hashedToken,
  copy,
  toggleItemSelected,
  handleFolderDownload,
}: {
  child: OdFolderChildren
  path: string
  compact: boolean
  selected: boolean
  generating: boolean
  hashedToken: string | null
  copy: ReturnType<typeof useCopyLink>
  toggleItemSelected: (id: string) => void
  handleFolderDownload: (path: string, id: string, name?: string) => () => void
}) {
  const t = useTranslations()
  const itemPath = `${path === '/' ? '' : path}/${encodeURIComponent(c.name)}`
  const fileUrl = rawFileUrl(itemPath, hashedToken ? { odpt: hashedToken } : {})

  return (
    <div data-hover-item className="folder-list-row flex items-center">
      <Link prefetch={false} href={itemPath} className="min-w-0 flex-1 text-gray-700 dark:text-gray-400">
        <FileListItem fileContent={c} />
      </Link>

      <div className={`${rightCell} text-gray-700 dark:text-gray-400`}>
        {c.folder ? (
          <>
            <button
              type="button"
              title={t('Copy folder permalink')}
              className={rowAction}
              onClick={() => {
                void copy(`${getBaseUrl()}${itemPath}`, t('Copied folder permalink.'))
              }}
            >
              <Copy className="h-4 w-4" />
            </button>
            {generating ? (
              <Downloading title={t('Downloading folder, refresh page to cancel')} />
            ) : (
              <button
                type="button"
                title={t('Download folder')}
                className={rowAction}
                onClick={handleFolderDownload(itemPath, c.id, c.name)}
              >
                <CircleArrowDown className="h-4 w-4" />
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              title={t('Copy raw file permalink')}
              className={rowAction}
              onClick={() => {
                void copy(getBaseUrl() + fileUrl, t('Copied raw file permalink.'))
              }}
            >
              <Copy className="h-4 w-4" />
            </button>
            <a title={t('Download file')} className={rowAction} href={fileUrl}>
              <CircleArrowDown className="h-4 w-4" />
            </a>
          </>
        )}
        {!c.folder && !(c.name === '.password') && (
          <>
            <FileDeleteButton item={c} />
            <Checkbox checked={selected ? 2 : 0} onChange={() => toggleItemSelected(c.id)} title={t('Select file')} />
          </>
        )}
      </div>
      {compact && (
        <div className="flex shrink-0 items-center pr-2 md:hidden">
          {!c.folder && c.name !== '.password' && (
            <Checkbox checked={selected ? 2 : 0} onChange={() => toggleItemSelected(c.id)} title={t('Select file')} />
          )}
          <FileItemMenu
            item={c}
            path={itemPath}
            hashedToken={hashedToken}
            generating={generating}
            onDownloadFolder={handleFolderDownload(itemPath, c.id, c.name)}
          />
        </div>
      )}
    </div>
  )
})

const FolderListLayout = ({
  loading = false,
  empty = false,
  refreshing = false,
  onRefresh,
  path,
  hashedToken,
  folderChildren,
  selected,
  toggleItemSelected,
  totalSelected,
  toggleTotalSelected,
  totalGenerating,
  handleSelectedDownload,
  folderGenerating,
  handleSelectedPermalink,
  handleFolderDownload,
}) => {
  const copy = useCopyLink()
  const compact = useSyncExternalStore(subscribeCompact, isCompact, serverCompact)

  const t = useTranslations()
  const showRefreshing = refreshing && !loading && !empty

  return (
    <div className="rounded bg-white shadow-xs dark:bg-gray-900 dark:text-gray-100">
      <div className="flex items-center border-b border-gray-900/10 text-xs font-bold tracking-widest text-gray-600 uppercase dark:border-gray-500/30 dark:text-gray-300">
        <div className={`${rowShell} flex-1 py-2`}>
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span>{t('Name')}</span>
            <span
              aria-hidden="true"
              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-gray-400 transition-opacity duration-150 motion-reduce:transition-none ${
                showRefreshing ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {showRefreshing && <LoadingIcon size="sm" className="max-h-full max-w-full" />}
            </span>
          </div>
          <div className={dateWidth}>{t('Last Modified')}</div>
          <div className={sizeWidth}>{t('Size')}</div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-0.5 pr-2 text-gray-700 md:w-[100px] dark:text-gray-400">
          <button
            title={t('Copy selected files permalink')}
            className={actionButton}
            disabled={totalSelected === 0}
            onClick={() => {
              void copy(handleSelectedPermalink(getBaseUrl()), t('Copied selected files permalink.'))
            }}
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            title={t(totalGenerating ? 'Downloading selected files...' : 'Download selected files')}
            aria-label={t('Download selected files')}
            aria-busy={totalGenerating}
            className={actionButton}
            disabled={loading || totalSelected === 0 || totalGenerating}
            onClick={handleSelectedDownload}
          >
            {totalGenerating ? <LoadingIcon size="sm" /> : <CircleArrowDown className="h-4 w-4" />}
          </button>
          <Checkbox
            checked={totalSelected}
            disabled={loading}
            onChange={toggleTotalSelected}
            indeterminate={true}
            title={t('Select files')}
          />
        </div>
      </div>

      <DirectoryBody
        key={path}
        loading={loading}
        empty={empty}
        refreshing={refreshing}
        onRefresh={onRefresh}
        placeholder={
          <div aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex h-10 items-center">
                <div className={`${rowShell} flex-1`}>
                  <div className={nameArea}>
                    <div className="w-5 shrink-0">
                      <Skeleton className="h-4 w-4" />
                    </div>
                    <Skeleton className={`h-3 ${index % 2 ? 'w-32' : 'w-44'} max-w-[65%]`} />
                  </div>
                  <div className={dateWidth}>
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <div className={sizeWidth}>
                    <Skeleton className="h-3 w-12" />
                  </div>
                </div>
                <div className={rightCell}>
                  <Skeleton className="h-4 w-20" />
                </div>
              </div>
            ))}
          </div>
        }
      >
        <HoverSurface className="rounded-b">
          {folderChildren.map((c: OdFolderChildren) => (
            <FolderListRow
              key={c.id}
              child={c}
              path={path}
              compact={compact}
              selected={Boolean(selected[c.id])}
              generating={Boolean(folderGenerating[c.id])}
              hashedToken={c.folder ? null : hashedToken}
              copy={copy}
              toggleItemSelected={toggleItemSelected}
              handleFolderDownload={handleFolderDownload}
            />
          ))}
        </HoverSurface>
      </DirectoryBody>
    </div>
  )
}

export default FolderListLayout
