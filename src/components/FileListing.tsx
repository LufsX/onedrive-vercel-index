'use client'

import { useClientConfig } from './ClientConfigProvider'

import type { OdFileObject, OdFolderChildren, OdFolderObject } from '../types'
import type { ParsedUrlQuery } from 'querystring'
import { FC, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CircleChevronDown, RotateCw } from 'lucide-react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useTranslations } from './ClientProviders'

import useLocalStorage from '../utils/useLocalStorage'
import { getPreviewType, preview } from '../utils/getPreviewType'
import { useProtectedSWRInfinite } from '../utils/fetchWithSWR'
import { getStoredToken } from '../utils/protectedRouteHandler'
import { navigationTargets } from '../utils/navigationTarget'

import SwitchLayout, { layouts } from './SwitchLayout'
import Loading, { LoadingIcon } from './Loading'
import { PreviewContainer } from './previews/Containers'
import { PreviewToolbarTarget } from './previews/PreviewToolbar'

import FolderListLayout from './FolderListLayout'
import FeatureBoundary from './FeatureBoundary'
import UploadControls from './UploadControls'
import { useUploads } from './UploadProvider'
import Breadcrumb from './Breadcrumb'
import { CreateFolderButton, FileManagerProvider } from './FileManager'
import DirectoryError from './folder/DirectoryError'
import { rawFileUrl } from '../utils/rawFileUrl'
// Matches the filename heuristic in src/lib/driveListing.ts so direct folder loads render the skeleton instead of PreviewLoading.
const looksLikeFilePath = (path: string): boolean => {
  const rawSegment = path.split('/').filter(Boolean).pop() ?? ''
  if (!rawSegment) return false
  let segment = rawSegment
  try {
    segment = decodeURIComponent(rawSegment)
  } catch {
    // Keep the raw segment when percent-encoding is malformed.
  }
  return /\.[^./]{1,16}$/.test(segment)
}

const formatCountSlot = (text: string, value: number, widthClass: string) => {
  const token = String(value)
  const index = text.indexOf(token)
  if (index === -1) return text
  return (
    <>
      {text.slice(0, index)}
      <span className={`inline-block text-center tabular-nums ${widthClass}`}>{token}</span>
      {text.slice(index + token.length)}
    </>
  )
}

const PreviewLoading = () => {
  const t = useTranslations()
  const toolbar = useContext(PreviewToolbarTarget)

  return (
    <>
      {toolbar &&
        createPortal(
          <span
            role="status"
            aria-label={t('Loading ...')}
            className="inline-flex h-7 w-7 items-center justify-center text-gray-400"
          >
            <LoadingIcon size="sm" />
          </span>,
          toolbar,
        )}
      <PreviewContainer>
        <Loading loadingText={t('Loading ...')} />
      </PreviewContainer>
    </>
  )
}

const FolderGridLayout = dynamic(() => import('./FolderGridLayout'), { loading: PreviewLoading })
const Auth = dynamic(() => import('./Auth'), { loading: PreviewLoading })
const FourOhFour = dynamic(() => import('./FourOhFour'), { loading: PreviewLoading })

// Preview dependencies are loaded only when a file needs that renderer.
const TablePreview = dynamic(() => import('./previews/TablePreview'), { ssr: false, loading: PreviewLoading })
const TextPreview = dynamic(() => import('./previews/TextPreview'), { ssr: false, loading: PreviewLoading })
const MarkdownPreview = memo(
  dynamic(() => import('./previews/MarkdownPreview'), { ssr: false, loading: PreviewLoading }),
)
// README rendering can load Markdown, math and syntax highlighting dependencies.
// Defer that work until the directory footer is near the viewport.
const FolderReadme = memo(function FolderReadme({
  file,
  path,
}: {
  file: OdFolderObject['value'][number]
  path: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!container.current) return
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={container} className="mt-4 min-h-36">
      {visible && <MarkdownPreview file={file} path={path} standalone={false} />}
    </div>
  )
})

const CodePreview = dynamic(() => import('./previews/CodePreview'), { ssr: false, loading: PreviewLoading })
const OfficePreview = dynamic(() => import('./previews/OfficePreview'), { ssr: false, loading: PreviewLoading })
const AudioPreview = dynamic(() => import('./previews/AudioPreview'), { ssr: false, loading: PreviewLoading })
const VideoPreview = dynamic(() => import('./previews/VideoPreview'), { ssr: false, loading: PreviewLoading })
const PDFPreview = dynamic(() => import('./previews/PDFPreview'), { ssr: false, loading: PreviewLoading })
const URLPreview = dynamic(() => import('./previews/URLPreview'), { ssr: false, loading: PreviewLoading })
const ImagePreview = dynamic(() => import('./previews/ImagePreview'), { ssr: false, loading: PreviewLoading })
const DefaultPreview = dynamic(() => import('./previews/DefaultPreview'), { ssr: false, loading: PreviewLoading })
const EPUBPreview = dynamic(() => import('./previews/EPUBPreview'), { ssr: false, loading: PreviewLoading })

/**
 * Convert url query into path string
 *
 * @param query Url query property
 * @returns Path string
 */
const queryToPath = (query?: ParsedUrlQuery) => {
  if (query) {
    const { path } = query
    if (!path) return '/'
    if (typeof path === 'string') return `/${encodeURIComponent(path)}`
    return `/${path.map(p => encodeURIComponent(p)).join('/')}`
  }
  return '/'
}

const FileListingContent: FC<{
  path: string
  onFolderChange: (path: string, isFolder: boolean | null, refresh: (removedId?: string) => Promise<unknown>) => void
}> = ({ path, onFolderChange }) => {
  const { protectedRoutes } = useClientConfig().siteConfig
  const [selection, setSelected] = useState<Record<string, boolean>>({})
  const [totalGenerating, setTotalGenerating] = useState<boolean>(false)
  const [folderGenerating, setFolderGenerating] = useState<{
    [key: string]: boolean
  }>({})

  const router = useRouter()
  const hashedToken = getStoredToken(path, protectedRoutes)
  const [layout, , layoutReady] = useLocalStorage('preferredLayout', layouts[0])

  const t = useTranslations()

  // Grid cards render preview images, which the listing includes when asked for.
  const { data, error, size, setSize, mutate, isValidating } = useProtectedSWRInfinite(path, hashedToken, {
    ...(layout.name === 'Grid' ? { thumbnails: 'medium' as const } : {}),
    enabled: layoutReady,
  })
  const retry = () => {
    void mutate().catch(() => undefined)
  }

  const { registerRefresh } = useUploads()
  useEffect(() => {
    if (!layoutReady) return
    return registerRefresh(path, () => mutate())
  }, [path, layoutReady, mutate, registerRefresh])

  // 403 with setupRequired means the site has no stored credentials yet: require admin setup.
  // Any other failure stays on the page, so a token refresh hiccup cannot throw the
  // visitor out to the OAuth wizard mid-browse.
  const setupRequired = error?.status === 403 && Boolean(error?.message?.setupRequired)

  useEffect(() => {
    if (setupRequired) {
      router.replace('/onedrive-vercel-index-oauth/step-0')
    }
  }, [setupRequired, router])

  const responses: any[] = useMemo(() => (data ? [].concat(...data) : []), [data])
  useLayoutEffect(() => {
    const isFolder = data ? Boolean(responses[0] && 'folder' in responses[0]) : error ? false : null
    onFolderChange(path, isFolder, async removedId => {
      if (removedId) {
        await mutate(
          pages =>
            pages?.map(page =>
              page?.folder
                ? {
                    ...page,
                    folder: {
                      ...page.folder,
                      value: page.folder.value.filter((child: OdFolderChildren) => child.id !== removedId),
                    },
                  }
                : page,
            ),
          { revalidate: false },
        )
      }
      return mutate()
    })
  }, [data, error, mutate, onFolderChange, path, responses])

  const folderChildren = useMemo<OdFolderObject['value']>(
    () => responses.flatMap(response => response?.folder?.value ?? []),
    [responses],
  )
  useEffect(() => {
    if (responses[0] && 'folder' in responses[0]) {
      navigationTargets.rememberFolder(path, folderChildren)
    } else if (responses[0] && 'file' in responses[0]) {
      navigationTargets.remember(path, 'file')
    }
  }, [path, responses, folderChildren])

  const readmeFile = useMemo(() => folderChildren.find(c => c.name.toLowerCase() === 'readme.md'), [folderChildren])
  const selectableFiles = useMemo(
    () => folderChildren.filter(c => !c.folder && c.name !== '.password'),
    [folderChildren],
  )
  // Selection and bulk actions are restricted to the currently loaded files.
  const selected = useMemo<Record<string, boolean>>(
    () => Object.fromEntries(selectableFiles.filter(c => selection[c.id]).map(c => [c.id, true])),
    [selectableFiles, selection],
  )
  const selectedCount = Object.keys(selected).length
  const totalSelected: 0 | 1 | 2 = selectedCount === 0 ? 0 : selectedCount === selectableFiles.length ? 2 : 1

  const toggleItemSelected = useCallback((id: string) => {
    setSelected(previous => {
      const next = { ...previous }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }, [])

  const toggleTotalSelected = useCallback(() => {
    setSelected(previous =>
      selectableFiles.every(c => previous[c.id]) ? {} : Object.fromEntries(selectableFiles.map(c => [c.id, true])),
    )
  }, [selectableFiles])

  // Selected file download
  const handleSelectedDownload = useCallback(async () => {
    const folderName = path.substring(path.lastIndexOf('/') + 1)
    const folder = folderName ? decodeURIComponent(folderName) : undefined
    const files = selectableFiles
      .filter(c => selected[c.id])
      .map(c => ({
        name: c.name,
        url: rawFileUrl(
          `${path === '/' ? '' : path}/${encodeURIComponent(c.name)}`,
          hashedToken ? { odpt: hashedToken } : {},
        ),
      }))

    if (files.length == 1) {
      const el = document.createElement('a')
      el.style.display = 'none'
      document.body.appendChild(el)
      el.href = files[0].url
      el.click()
      el.remove()
    } else if (files.length > 1) {
      setTotalGenerating(true)
      const controller = new AbortController()

      try {
        const { DownloadingToast, downloadMultipleFiles } = await import('./MultiFileDownloader')
        const toastId = toast.loading(<DownloadingToast onCancel={() => controller.abort()} />, { icon: null })
        await downloadMultipleFiles({ toastId, controller, files, folder })
          .then(() => {
            setTotalGenerating(false)
            toast.success(t('Finished downloading selected files.'), {
              id: toastId,
            })
          })
          .catch(() => {
            setTotalGenerating(false)
            if (controller.signal.aborted && controller.signal.reason?.name === 'AbortError')
              toast(t('Cancelled'), { id: toastId })
            else toast.error(t('Failed to download selected files.'), { id: toastId })
          })
      } catch {
        setTotalGenerating(false)
        toast.error(t('Failed to download selected files.'))
      }
    }
  }, [selectableFiles, selected, path, hashedToken, t])

  // Get selected file permalink
  const handleSelectedPermalink = useCallback(
    (baseUrl: string) => {
      return selectableFiles
        .filter(c => selected[c.id])
        .map(
          c =>
            baseUrl +
            rawFileUrl(
              `${path === '/' ? '' : path}/${encodeURIComponent(c.name)}`,
              hashedToken ? { odpt: hashedToken } : {},
            ),
        )
        .join('\n')
    },
    [selectableFiles, selected, path, hashedToken],
  )

  // Folder recursive download
  const handleFolderDownload = useCallback(
    (path: string, id: string, name?: string) => async () => {
      setFolderGenerating(previous => ({ ...previous, [id]: true }))
      const controller = new AbortController()
      try {
        const { DownloadingToast, downloadTreelikeMultipleFiles, traverseFolder } =
          await import('./MultiFileDownloader')
        const files = (async function* () {
          for await (const { meta: c, path: p, isFolder, error } of traverseFolder(
            path,
            protectedRoutes,
            controller.signal,
          )) {
            if (error) {
              toast.error(
                t('Failed to download folder {{path}}: {{status}} {{message}} Skipped it to continue.', {
                  path: p,
                  status: error.status,
                  message: error.message,
                }),
              )
              continue
            }
            const hashedTokenForPath = getStoredToken(p, protectedRoutes)
            yield {
              name: c?.name,
              url: rawFileUrl(p, hashedTokenForPath ? { odpt: hashedTokenForPath } : {}),
              path: p,
              isFolder,
            }
          }
        })()

        const toastId = toast.loading(<DownloadingToast onCancel={() => controller.abort()} />, { icon: null })

        await downloadTreelikeMultipleFiles({
          toastId,
          controller,
          files,
          basePath: path,
          folder: name,
        })
          .then(() => {
            setFolderGenerating(previous => ({ ...previous, [id]: false }))
            toast.success(t('Finished downloading folder.'), { id: toastId })
          })
          .catch(() => {
            setFolderGenerating(previous => ({ ...previous, [id]: false }))
            if (controller.signal.aborted && controller.signal.reason?.name === 'AbortError')
              toast(t('Cancelled'), { id: toastId })
            else toast.error(t('Failed to download folder.'), { id: toastId })
          })
      } catch {
        setFolderGenerating(previous => ({ ...previous, [id]: false }))
        toast.error(t('Failed to download folder.'))
      }
    },
    [t, protectedRoutes],
  )

  if (error && (!data || error.status === 401 || error.status === 403)) {
    if (setupRequired) {
      return <div />
    }

    return (
      <PreviewContainer>
        {error.status === 401 ? (
          <Auth redirect={path} />
        ) : error.status === 404 ? (
          <FourOhFour
            errorMsg={typeof error.message?.error === 'string' ? error.message.error : JSON.stringify(error.message)}
          />
        ) : (
          <DirectoryError status={error.status} retrying={isValidating} onRetry={retry} />
        )}
      </PreviewContainer>
    )
  }
  const pageError = Boolean(error && data)
  const requestStatus = error ? 'error' : isValidating ? (data ? 'refreshing' : 'loading') : 'ready'
  const isLoadingMore = !pageError && size > (data?.length ?? 0)
  const isReachingEnd = Boolean(data && !data[data.length - 1]?.next)
  const onlyOnePage = !data || typeof data[0]?.next === 'undefined'

  const expectedTarget = navigationTargets.get(path) ?? (looksLikeFilePath(path) ? 'file' : 'folder')
  if (!data && expectedTarget !== 'folder') {
    return <PreviewLoading />
  }

  if (!data || (responses[0] && 'folder' in responses[0])) {
    // Folder layout component props
    const folderProps = {
      loading: !data,
      empty: Boolean(data && folderChildren.length === 0 && isReachingEnd),
      refreshing: requestStatus === 'refreshing' && !isLoadingMore,
      onRefresh: retry,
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
    }
    const pageCount = data?.length ?? 0

    return (
      <>
        {layout.name === 'Grid' ? (
          <FeatureBoundary>
            <FolderGridLayout {...folderProps} />
          </FeatureBoundary>
        ) : (
          <FolderListLayout {...folderProps} />
        )}

        {!onlyOnePage && (
          <div className="rounded-b bg-white dark:bg-gray-900 dark:text-gray-100">
            <div className="border-b border-gray-200 p-3 text-center font-mono text-sm leading-5 text-gray-400 tabular-nums dark:border-gray-700">
              {formatCountSlot(t('- showing {{count}} page(s) ', { count: pageCount }), pageCount, 'min-w-[2ch]')}
              {formatCountSlot(
                t('of {{count}} file(s) -', { count: folderChildren.length, context: 'loaded' }),
                folderChildren.length,
                'min-w-[3ch]',
              )}
            </div>
            <button
              type="button"
              className={`flex w-full items-center justify-center gap-2 p-3 text-sm leading-5 disabled:cursor-not-allowed ${
                !pageError && (isLoadingMore || isReachingEnd)
                  ? 'opacity-60'
                  : 'dark:hover:bg-gray-850 hover:bg-gray-100'
              }`}
              onClick={() => {
                if (pageError) {
                  retry()
                  return
                }
                void setSize(size + 1).catch(() => undefined)
              }}
              disabled={pageError ? isValidating : isValidating || isLoadingMore || isReachingEnd}
            >
              {pageError ? (
                <>
                  {isValidating ? <LoadingIcon size="sm" /> : <RotateCw className="h-4 w-4" />}
                  <span>{t(isValidating ? 'Retrying...' : 'Retry')}</span>
                </>
              ) : isLoadingMore ? (
                <>
                  <LoadingIcon size="sm" />
                  <span>{t('Loading ...')}</span>
                </>
              ) : isReachingEnd ? (
                <span>{t('No more files')}</span>
              ) : (
                <>
                  <span>{t('Load more')}</span>
                  <CircleChevronDown className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}

        {pageError && <DirectoryError status={error.status} hasData retrying={isValidating} onRetry={retry} />}

        {readmeFile && (
          <FeatureBoundary key={readmeFile.id}>
            <FolderReadme file={readmeFile} path={path} />
          </FeatureBoundary>
        )}
      </>
    )
  }

  if (responses[0] && 'file' in responses[0] && responses.length === 1) {
    const file = responses[0].file as OdFileObject
    const previewType = getPreviewType(file.name, { video: Boolean(file.video) })

    if (previewType) {
      switch (previewType) {
        case preview.image:
          return <ImagePreview file={file} />

        case preview.table:
          return <TablePreview />

        case preview.text:
          return <TextPreview />

        case preview.code:
          return <CodePreview file={file} />

        case preview.markdown:
          return <MarkdownPreview file={file} path={path} />

        case preview.video:
          return <VideoPreview file={file} />

        case preview.audio:
          return <AudioPreview file={file} />

        case preview.pdf:
          return <PDFPreview file={file} />

        case preview.office:
          return <OfficePreview file={file} />

        case preview.epub:
          return <EPUBPreview />

        case preview.url:
          return <URLPreview />

        default:
          return <DefaultPreview file={file} />
      }
    } else {
      return <DefaultPreview file={file} />
    }
  }

  return (
    <PreviewContainer>
      <FourOhFour errorMsg={t('Cannot preview {{path}}', { path })} />
    </PreviewContainer>
  )
}
const FileListing: FC<{ query?: ParsedUrlQuery }> = ({ query }) => {
  const path = queryToPath(query)
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  const [folderStatus, setFolderStatus] = useState<{ path: string; isFolder: boolean | null }>({ path, isFolder: null })
  const refreshFolder = useRef<(removedId?: string) => Promise<unknown>>(async () => undefined)
  const onFolderChange = useCallback(
    (folder: string, isFolder: boolean | null, refresh: (removedId?: string) => Promise<unknown>) => {
      refreshFolder.current = refresh
      setFolderStatus(previous =>
        previous.path === folder && previous.isFolder === isFolder ? previous : { path: folder, isFolder },
      )
    },
    [],
  )
  const expectedTarget = navigationTargets.get(path) ?? (looksLikeFilePath(path) ? 'file' : 'folder')
  const isFolder =
    folderStatus.path === path && folderStatus.isFolder !== null
      ? folderStatus.isFolder
      : expectedTarget === 'folder'

  return (
    <FileManagerProvider key={path} path={path} onRefresh={removedId => refreshFolder.current(removedId)}>
      <div>
        <nav className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3 sm:pl-1">
          <div className="min-w-0 flex-1 basis-48">
            <Breadcrumb query={query} />
          </div>
          <div
            ref={setToolbar}
            data-file-actions
            className="relative ml-auto flex max-w-full flex-wrap items-center justify-end gap-1 empty:hidden"
          >
            {isFolder && (
              <>
                <CreateFolderButton />
                <UploadControls path={path} />
                <SwitchLayout />
              </>
            )}
          </div>
        </nav>
        <PreviewToolbarTarget.Provider value={toolbar}>
          <FeatureBoundary key={path}>
            <FileListingContent path={path} onFolderChange={onFolderChange} />
          </FeatureBoundary>
        </PreviewToolbarTarget.Provider>
      </div>
    </FileManagerProvider>
  )
}

export default FileListing
