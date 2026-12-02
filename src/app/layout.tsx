import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { cookies } from 'next/headers'

import '../styles/globals.css'

import siteConfig from '../../config/site.config'
import apiConfig from '../../config/api.config'
import { ConfigProvider } from '../components/ClientConfigProvider'
import ClientProviders from '../components/ClientProviders'
import BrandIconsProvider from '../components/BrandIconsProvider'
import { brandIcons } from '../lib/brandIcons'
import ProgressBar from '../components/ProgressBar'
import UploadProvider from '../components/UploadProvider'
import ThirdPartyScripts from '../components/ThirdPartyScripts'
import { getLocale, getMessages } from '../lib/i18n'
import { isAdminConfigurationValid } from '../lib/adminAuth'
import AdminSessionProvider, { type AdminSessionBootstrap } from '../components/AdminSessionProvider'

export const dynamic = 'force-dynamic'

const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  variable: '--font-inter',
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
})

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  preload: false,
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  variable: '--font-jetbrains-mono',
  adjustFontFallback: false,
  fallback: ['JetBrains Mono Fallback'],
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
})

const GENERIC_FONT_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
])

function formatFontFamilyList(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\r\n\0]/g, '')
    .split(',')
    .map(part =>
      part
        .trim()
        .replace(/^['"]+|['"]+$/g, '')
        .trim(),
    )
    .filter(Boolean)
    .map(name => (GENERIC_FONT_FAMILIES.has(name.toLowerCase()) ? name : `'${name.replace(/[\\']/g, '\\$&')}'`))
    .join(', ')
}

function getCustomFontStyle(config: {
  googleFontSans?: unknown
  googleFontMono?: unknown
  googleFontLinks?: unknown
}): React.CSSProperties | undefined {
  const hasExternalLinks = Array.isArray(config.googleFontLinks) && config.googleFontLinks.length > 0
  const rawSans = typeof config.googleFontSans === 'string' ? config.googleFontSans.trim() : ''
  const rawMono = typeof config.googleFontMono === 'string' ? config.googleFontMono.trim() : ''
  const customSans = rawSans && (hasExternalLinks || rawSans !== 'Inter') ? formatFontFamilyList(rawSans) : ''
  const customMono = rawMono && (hasExternalLinks || rawMono !== 'JetBrains Mono') ? formatFontFamilyList(rawMono) : ''

  if (!customSans && !customMono) return undefined
  return {
    ...(customSans ? { '--font-sans': `${customSans}, var(--font-sans-default)` } : {}),
    ...(customMono ? { '--font-mono': `${customMono}, var(--font-mono-default)` } : {}),
  } as React.CSSProperties
}

export function generateMetadata(): Metadata {
  return {
    title: siteConfig.title,
    description: `浏览、预览和下载${siteConfig.title}中共享的 OneDrive 文件。`,
    robots: { index: false, follow: false },
    icons: { icon: '/favicon.ico' },
  }
}

export const viewport: Viewport = {
  viewportFit: 'cover',
  colorScheme: 'light dark',
}

type RootLayoutProps = {
  children: React.ReactNode
  params: Promise<Record<string, never>>
}

export default async function RootLayout(props: RootLayoutProps) {
  const locale = await getLocale()
  const messages = await getMessages(locale)
  const cookieStore = await cookies()
  const adminBootstrap: AdminSessionBootstrap = {
    status: !process.env.ADMIN_PASSWORD_HASH ? 'uninitialized' : isAdminConfigurationValid() ? 'anonymous' : 'error',
    hasSessionCookie: cookieStore.has('admin_session'),
  }
  const publicSiteConfig = {
    userPrincipalName: siteConfig.userPrincipalName,
    icon: siteConfig.icon,
    title: siteConfig.title,
    baseDirectory: siteConfig.baseDirectory,
    footer: siteConfig.footer,
    protectedRoutes: siteConfig.protectedRoutes,
    email: siteConfig.email,
    links: siteConfig.links,
    datetimeFormat: siteConfig.datetimeFormat,
  }
  const publicApiConfig = {
    clientId: apiConfig.clientId,
    redirectUri: apiConfig.redirectUri,
    authApi: apiConfig.authApi,
    driveApi: apiConfig.driveApi,
    scope: apiConfig.scope,
  }

  const customFontStyle = getCustomFontStyle(siteConfig)

  return (
    <html lang={locale} className={`${inter.variable} ${jetbrainsMono.variable}`} style={customFontStyle}>
      {siteConfig.googleFontLinks.length > 0 && (
        <head>
          {siteConfig.googleFontLinks.map(link => (
            <link key={link} rel="stylesheet" href={link} />
          ))}
        </head>
      )}
      <body>
        <ThirdPartyScripts />

        <ProgressBar />

        <ClientProviders messages={messages} locale={locale}>
          <ConfigProvider siteConfig={publicSiteConfig} apiConfig={publicApiConfig}>
            <AdminSessionProvider bootstrap={adminBootstrap}>
              <BrandIconsProvider icons={brandIcons}>
                <UploadProvider>{props.children}</UploadProvider>
              </BrandIconsProvider>
            </AdminSessionProvider>
          </ConfigProvider>
        </ClientProviders>
      </body>
    </html>
  )
}
