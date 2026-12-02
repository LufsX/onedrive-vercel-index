'use client'

import { useClientConfig } from '../ClientConfigProvider'

import { Children, isValidElement, lazy, Suspense, useState, type FC } from 'react'
import { Eye, FileText } from 'lucide-react'
import { rawFileUrl } from '../../utils/rawFileUrl'
import { getStoredToken } from '../../utils/protectedRouteHandler'
import ReactMarkdown, { type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { useTranslations } from '../ClientProviders'

import '../../styles/markdown-github.css'

import useFileContent from '../../utils/fetchOnMount'
import FourOhFour from '../FourOhFour'
import Loading from '../Loading'
import DownloadButtonGroup from '../DownloadBtnGtoup'
import { DownloadBtnContainer, PreviewContainer } from './Containers'
import PreviewToolbar from './PreviewToolbar'
const MarkdownMath = lazy(() => import('./MarkdownMath'))

function MarkdownCode({ node, className, children }: React.ComponentProps<'code'> & ExtraProps) {
  if (node && className?.split(' ').includes('math-inline')) {
    return (
      <Suspense fallback={<code>{children}</code>}>
        <MarkdownMath node={node} />
      </Suspense>
    )
  }
  return <code className={className}>{children}</code>
}

const MarkdownCodeBlock = lazy(() => import('./MarkdownCodeBlock'))

const MarkdownPreview: FC<{
  file: any
  path: string
  standalone?: boolean
}> = ({ file, path, standalone = true }) => {
  const { protectedRoutes } = useClientConfig().siteConfig
  // The parent folder of the markdown file, which is also the relative image folder
  const parentPath = standalone ? path.substring(0, path.lastIndexOf('/')) : path

  const {
    response: content,
    error,
    validating,
  } = useFileContent(rawFileUrl(`${parentPath}/${encodeURIComponent(file.name)}`), path, protectedRoutes)
  const t = useTranslations()
  const [view, setView] = useState<'preview' | 'source'>('preview')
  const toolbar = standalone && (
    <PreviewToolbar
      label={t('Markdown view')}
      actions={[
        {
          id: 'preview',
          label: t('Preview'),
          icon: Eye,
          selected: view === 'preview',
          onSelect: () => setView('preview'),
        },
        {
          id: 'source',
          label: t('Source'),
          icon: FileText,
          selected: view === 'source',
          onSelect: () => setView('source'),
        },
      ]}
    />
  )

  const imageUrl = (src: string) => {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(src)) return src
    const resolved = new URL(src, `https://preview.invalid${parentPath.replace(/\/$/, '')}/`)
    const token = getStoredToken(resolved.pathname, protectedRoutes)
    return rawFileUrl(resolved.pathname, token ? { odpt: token } : {})
  }
  // Custom renderer:
  const customRenderer = {
    // img: to render images in markdown with relative file paths
    img: ({ alt, src, title, width, height, style }: React.ComponentProps<'img'>) => {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={alt}
          src={imageUrl(String(src ?? ''))}
          title={title}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          style={style}
        />
      )
    },
    a: ({ href, children, title }: React.ComponentProps<'a'>) => {
      const resolved =
        !href || href.startsWith('#') || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)
          ? href
          : (() => {
              const url = new URL(href, `https://preview.invalid${parentPath.replace(/\/$/, '')}/`)
              return url.pathname + url.search + url.hash
            })()
      return (
        <a href={resolved} title={title}>
          {children}
        </a>
      )
    },
    // The parent pre owns fenced blocks; HAST nodes have no parentNode.
    code: MarkdownCode,
    pre: ({ node, children }: React.ComponentProps<'pre'> & ExtraProps) => {
      const child = Children.toArray(children)[0]
      if (!isValidElement<{ className?: string; children?: React.ReactNode }>(child) || child.type !== MarkdownCode) {
        return <pre>{children}</pre>
      }
      const language = /language-([^\s]+)/.exec(child.props.className || '')?.[1] || 'text'
      if (node && language === 'math') {
        return (
          <Suspense
            fallback={
              <pre>
                <code>{child.props.children}</code>
              </pre>
            }
          >
            <MarkdownMath node={node} />
          </Suspense>
        )
      }
      return (
        <pre>
          <Suspense fallback={<code>{child.props.children}</code>}>
            <MarkdownCodeBlock code={String(child.props.children ?? '').replace(/\n$/, '')} language={language} />
          </Suspense>
        </pre>
      )
    },
  }

  if (error) {
    return (
      <PreviewContainer>
        {toolbar}
        <FourOhFour errorMsg={error} />
      </PreviewContainer>
    )
  }
  if (validating) {
    return (
      <>
        {toolbar}
        <PreviewContainer>
          <Loading loadingText={t('Loading file content...')} />
        </PreviewContainer>
        {standalone && (
          <DownloadBtnContainer>
            <DownloadButtonGroup />
          </DownloadBtnContainer>
        )}
      </>
    )
  }

  return (
    <div>
      {toolbar}
      <PreviewContainer>
        {view === 'source' && standalone ? (
          <pre className="overflow-x-auto p-0 text-sm md:p-3">{content}</pre>
        ) : (
          <div className="markdown-body">
            <ReactMarkdown
              skipHtml
              // @ts-ignore
              remarkPlugins={[remarkGfm, remarkMath]}
              components={customRenderer}
            >
              {content}
            </ReactMarkdown>
          </div>
        )}
      </PreviewContainer>
      {standalone && (
        <DownloadBtnContainer>
          <DownloadButtonGroup />
        </DownloadBtnContainer>
      )}
    </div>
  )
}

export default MarkdownPreview
