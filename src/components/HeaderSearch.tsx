'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import useSWR, { type SWRResponse } from 'swr'

import { useClientConfig } from './ClientConfigProvider'
import { useTranslations } from './ClientProviders'
import FileIcon from './FileIcon'
import { LoadingIcon } from './Loading'
import { uiButton } from './uiStyles'
import { fetcher } from '../utils/fetchWithSWR'
import { searchResultPath } from '../utils/searchResultPath'
import useDeviceOS from '../utils/useDeviceOS'
import type { OdDriveItem, OdSearchResult } from '../types'
import styles from './HeaderSearch.module.css'

const EMPTY_RESULTS: OdSearchResult = []

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; result: OdSearchResult }
  | { status: 'error'; error: Error }

function useDriveItemSearch() {
  const { siteConfig } = useClientConfig()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchState>({ status: 'idle' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const trimmed = query.trim()

    if (trimmed.length === 0) {
      setResults({ status: 'idle' })
      return
    }

    const controller = new AbortController()
    setResults({ status: 'loading' })

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        const data = (await response.json()) as OdSearchResult
        if (!response.ok) throw new Error((data as { error?: string }).error || response.statusText)

        data.forEach(item => {
          item['path'] =
            'path' in item.parentReference
              ? (searchResultPath(item.parentReference.path, item.name, siteConfig.baseDirectory) ?? '')
              : ''
        })

        if (!controller.signal.aborted) setResults({ status: 'success', result: data })
      } catch (error) {
        if (!controller.signal.aborted) {
          setResults({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) })
        }
      }
    }, 300)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query, siteConfig.baseDirectory, attempt])

  return {
    query,
    setQuery,
    results,
    retry: () => setAttempt(value => value + 1),
  }
}

const SearchResultIcon = ({ driveItem }: { driveItem: OdSearchResult[number] }) => (
  <FileIcon
    name={driveItem.name}
    folder={!driveItem.file}
    className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400"
  />
)

function SearchResultItemTemplate({
  optionId,
  optionIndex,
  selected,
  driveItem,
  driveItemPath,
  itemDescription,
  disabled,
  loading = false,
  onNavigate,
}: {
  optionId: string
  optionIndex: number
  selected: boolean
  driveItem: OdSearchResult[number]
  driveItemPath: string
  itemDescription: string
  disabled: boolean
  loading?: boolean
  onNavigate: () => void
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    onNavigate()
  }

  return (
    <li role="presentation">
      <Link
        id={optionId}
        role="option"
        aria-selected={selected}
        aria-disabled={disabled || undefined}
        data-option-index={optionIndex}
        href={driveItemPath || '#'}
        prefetch={false}
        tabIndex={-1}
        onClick={handleClick}
        className={`${styles.option} ${disabled ? 'pointer-events-none cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <SearchResultIcon driveItem={driveItem} />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div
            className="truncate text-sm leading-5 font-medium text-gray-900 dark:text-gray-100"
            title={driveItem.name}
          >
            {driveItem.name}
          </div>
          <div
            className={`truncate font-mono text-xs leading-4 text-gray-500 dark:text-gray-400${
              loading ? 'motion-safe:animate-pulse' : ''
            }`}
            title={itemDescription}
          >
            {itemDescription}
          </div>
        </div>
      </Link>
    </li>
  )
}

function SearchResultItemLoadRemote({
  result,
  optionId,
  optionIndex,
  selected,
  onResolvePath,
  onNavigate,
}: {
  result: OdSearchResult[number]
  optionId: string
  optionIndex: number
  selected: boolean
  onResolvePath: (id: string, path: string | null) => void
  onNavigate: () => void
}) {
  const { baseDirectory } = useClientConfig().siteConfig
  const { data, error }: SWRResponse<OdDriveItem, { status: number; message: any }> = useSWR(
    [`/api/item?id=${result.id}`],
    fetcher,
  )

  const t = useTranslations()
  const resolvedPath = data ? searchResultPath(data.parentReference.path, data.name, baseDirectory) : null

  useEffect(() => {
    onResolvePath(result.id, resolvedPath)
  }, [onResolvePath, result.id, resolvedPath])

  if (error) {
    return (
      <SearchResultItemTemplate
        optionId={optionId}
        optionIndex={optionIndex}
        selected={selected}
        driveItem={result}
        driveItemPath=""
        itemDescription={typeof error.message?.error === 'string' ? error.message.error : JSON.stringify(error.message)}
        disabled={true}
        onNavigate={onNavigate}
      />
    )
  }
  if (!data) {
    return (
      <SearchResultItemTemplate
        optionId={optionId}
        optionIndex={optionIndex}
        selected={selected}
        driveItem={result}
        driveItemPath=""
        itemDescription={t('Loading ...')}
        disabled={true}
        loading={true}
        onNavigate={onNavigate}
      />
    )
  }

  return (
    <SearchResultItemTemplate
      optionId={optionId}
      optionIndex={optionIndex}
      selected={selected}
      driveItem={result}
      driveItemPath={resolvedPath ?? ''}
      itemDescription={resolvedPath ? decodeURIComponent(resolvedPath) : t('Could not resolve this file path.')}
      disabled={!resolvedPath}
      onNavigate={onNavigate}
    />
  )
}

function SearchResultItem({
  result,
  optionId,
  optionIndex,
  selected,
  onResolvePath,
  onNavigate,
}: {
  result: OdSearchResult[number]
  optionId: string
  optionIndex: number
  selected: boolean
  onResolvePath: (id: string, path: string | null) => void
  onNavigate: () => void
}) {
  if (result.path === '') {
    return (
      <SearchResultItemLoadRemote
        result={result}
        optionId={optionId}
        optionIndex={optionIndex}
        selected={selected}
        onResolvePath={onResolvePath}
        onNavigate={onNavigate}
      />
    )
  }

  const driveItemPath = decodeURIComponent(result.path)
  return (
    <SearchResultItemTemplate
      optionId={optionId}
      optionIndex={optionIndex}
      selected={selected}
      driveItem={result}
      driveItemPath={result.path}
      itemDescription={driveItemPath}
      disabled={false}
      onNavigate={onNavigate}
    />
  )
}

export default function HeaderSearch() {
  const router = useRouter()
  const t = useTranslations()
  const os = useDeviceOS()
  const listboxId = useId()

  const { query, setQuery, results, retry } = useDriveItemSearch()
  const [focused, setFocused] = useState(false)
  const [selection, setSelection] = useState<{ results: SearchState; index: number }>({ results, index: -1 })

  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const activeSourceRef = useRef<'keyboard' | 'pointer'>('keyboard')
  const resolvedPathsRef = useRef<Map<string, string>>(new Map())

  const items = results.status === 'success' ? results.result : EMPTY_RESULTS
  const isOpen = focused && results.status !== 'idle'
  const activeIndex = selection.results === results ? selection.index : -1

  const setActiveIndex = useCallback(
    (next: number | ((prev: number) => number)) => {
      setSelection(prev => {
        const current = prev.results === results ? prev.index : -1
        const index = typeof next === 'function' ? next(current) : next
        return { results, index }
      })
    },
    [results],
  )

  const handleResolvePath = useCallback((id: string, path: string | null) => {
    if (path) resolvedPathsRef.current.set(id, path)
    else resolvedPathsRef.current.delete(id)
  }, [])

  const closeAndBlur = useCallback(() => {
    setFocused(false)
    setActiveIndex(-1)
    inputRef.current?.blur()
  }, [setActiveIndex])

  // Keep keyboard-selected result scrolled into view without shifting pointer hovers.
  useEffect(() => {
    if (!isOpen || activeIndex < 0 || activeSourceRef.current !== 'keyboard') return
    const option = listRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`)
    option?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, isOpen])

  // Global Cmd+K / Ctrl+K focuses the inline header search input.
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      const modifierPressed = os === 'mac' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (event.code !== 'KeyK' || !modifierPressed || event.altKey || event.shiftKey) return

      const target = event.composedPath()[0]
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.matches(
            'input, textarea, select, [role="searchbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="radio"], [role="textbox"]',
          ))
      ) {
        return
      }

      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [os])

  const openSelectedResult = useCallback(() => {
    if (!isOpen || items.length === 0) return
    const targetIndex = activeIndex >= 0 && activeIndex < items.length ? activeIndex : 0
    const target = items[targetIndex]
    if (!target) return
    const href = target.path || resolvedPathsRef.current.get(target.id) || ''
    if (!href) return
    closeAndBlur()
    router.push(href)
  }, [activeIndex, closeAndBlur, isOpen, items, router])

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!isOpen || items.length === 0) return
      event.preventDefault()
      activeSourceRef.current = 'keyboard'
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex(prev => (prev + step + items.length + (prev === -1 && step < 0 ? 1 : 0)) % items.length)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      openSelectedResult()
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      if (query.length > 0) {
        setQuery('')
        setActiveIndex(-1)
      } else {
        closeAndBlur()
      }
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    openSelectedResult()
  }

  const handleListMouseMove = (event: MouseEvent<HTMLUListElement>) => {
    const target = (event.target as Element | null)?.closest<HTMLElement>('[data-option-index]')
    if (!target) return
    const index = Number(target.dataset.optionIndex)
    if (Number.isInteger(index) && index !== activeIndex) {
      activeSourceRef.current = 'pointer'
      setActiveIndex(index)
    }
  }

  const activeDescendant =
    isOpen && activeIndex >= 0 && activeIndex < items.length ? `${listboxId}-option-${activeIndex}` : undefined

  return (
    <form
      ref={formRef}
      role="search"
      data-header-search=""
      data-has-query={query.length > 0 ? 'true' : undefined}
      className={styles.search}
      onSubmit={handleSubmit}
      onFocus={() => setFocused(true)}
      onBlur={event => {
        if (!formRef.current?.contains(event.relatedTarget as Node | null)) {
          setFocused(false)
          setActiveIndex(-1)
        }
      }}
    >
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t('Search ...')}
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        autoComplete="off"
        spellCheck={false}
        placeholder={t('Search ...')}
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={handleInputKeyDown}
        className={`${styles.input} border border-gray-400/25 bg-gray-100 text-sm leading-5 text-gray-900 placeholder:text-gray-500 focus:border-gray-400/50 focus:bg-white focus:ring-2 focus:ring-blue-400 focus:outline-hidden dark:border-gray-500/30 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400 dark:focus:bg-gray-900`}
      />

      <Search aria-hidden="true" className={`${styles.icon} text-gray-500 dark:text-gray-400`} />

      {os !== '' && (
        <kbd
          aria-hidden="true"
          className={`${styles.kbd} rounded border border-gray-400/25 px-1.5 py-0.5 font-mono text-xs leading-4 text-gray-500 dark:border-gray-500/40 dark:text-gray-400`}
        >
          {os === 'mac' ? '⌘ K' : 'Ctrl K'}
        </kbd>
      )}

      {isOpen && (
        <div
          onMouseDown={event => event.preventDefault()}
          className={`${styles.panel} border border-gray-900/10 bg-white shadow-lg dark:border-gray-500/30 dark:bg-gray-900 dark:text-gray-100`}
        >
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={t('Search ...')}
            data-scrollbar="thin"
            className={styles.results}
            onMouseMove={handleListMouseMove}
          >
            {results.status === 'loading' && (
              <li
                role="presentation"
                className={`${styles.status} text-sm leading-5 font-medium text-gray-600 dark:text-gray-300`}
              >
                <LoadingIcon size="sm" className="shrink-0" />
                <span>{t('Loading ...')}</span>
              </li>
            )}
            {results.status === 'error' && (
              <li role="presentation" className={styles.status}>
                <div
                  role="alert"
                  className="flex max-w-full min-w-0 flex-col items-center gap-2 text-center text-sm font-medium"
                >
                  <p className="max-w-full text-xs [overflow-wrap:anywhere] text-gray-600 dark:text-gray-300">
                    {t('Error: {{message}}', { message: results.error.message })}
                  </p>
                  <button type="button" className={`${uiButton} h-7 px-2.5 text-xs`} onClick={retry}>
                    {t('Retry')}
                  </button>
                </div>
              </li>
            )}
            {results.status === 'success' &&
              (items.length === 0 ? (
                <li
                  role="presentation"
                  className={`${styles.status} text-center text-sm leading-5 font-medium text-gray-600 dark:text-gray-300`}
                >
                  {t('No matching files found.')}
                </li>
              ) : (
                items.map((result, index) => (
                  <SearchResultItem
                    key={result.id}
                    result={result}
                    optionId={`${listboxId}-option-${index}`}
                    optionIndex={index}
                    selected={index === activeIndex}
                    onResolvePath={handleResolvePath}
                    onNavigate={closeAndBlur}
                  />
                ))
              ))}
          </ul>
        </div>
      )}
    </form>
  )
}
