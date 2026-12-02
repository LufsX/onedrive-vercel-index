'use client'

import { useClientConfig } from './ClientConfigProvider'

import { Mail } from 'lucide-react'
import { Toaster } from 'react-hot-toast'

import Link from 'next/link'
import Image from 'next/image'
import { useTranslations } from './ClientProviders'
import { useBrandIcons } from './BrandIconsProvider'

import BrandIcon from './BrandIcon'
import AdminAccess from './AdminAccess'
import HeaderSearch from './HeaderSearch'
import SwitchLang from './SwitchLang'
import styles from './Navbar.module.css'

const Navbar = () => {
  const { siteConfig } = useClientConfig()
  const icons = useBrandIcons()
  const t = useTranslations()

  return (
    <div className="sticky top-0 isolate z-[100] pt-[env(safe-area-inset-top)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 border-b border-gray-900/10 bg-white/80 backdrop-blur-md dark:border-gray-500/30 dark:bg-gray-900/80"
      />
      <Toaster
        toastOptions={{
          className:
            'rounded! border! border-gray-400/30! bg-white! text-gray-700! shadow-lg! dark:bg-gray-900! dark:text-gray-200!',
        }}
      />

      <div className="mx-auto w-full px-3 py-1 sm:px-4">
        <div className={`${styles.bar} relative flex w-full items-center justify-between gap-3`}>
          <div className={`${styles.brand} flex min-w-0 items-center`}>
            <AdminAccess>
              <Link
                href="/"
                className="flex min-w-0 items-center gap-2 py-2 transition-opacity duration-150 hover:opacity-80 motion-reduce:transition-none md:p-2 dark:text-white"
              >
                <Image
                  src={siteConfig.icon}
                  alt="icon"
                  width="25"
                  height="25"
                  className="shrink-0"
                  draggable={false}
                  preload
                />
                <span className="hidden max-w-56 truncate font-bold sm:block">{siteConfig.title}</span>
              </Link>
            </AdminAccess>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-1 text-gray-700 sm:gap-2">
            <HeaderSearch />

            <div className={`${styles.actions} flex shrink-0 items-center gap-1 sm:gap-2`}>
              <SwitchLang />

              {siteConfig.links.length !== 0 &&
                siteConfig.links.map((l: { name: string; link: string }) => {
                  const brandIcon = icons[l.name.toLowerCase()]
                  return (
                    <a
                      key={l.name}
                      aria-label={t(l.name)}
                      title={t(l.name)}
                      href={l.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex shrink-0 items-center gap-1.5 rounded p-2 transition-colors duration-150 hover:bg-gray-100 motion-reduce:transition-none dark:text-white dark:hover:bg-gray-800"
                    >
                      <span className="flex h-4 w-4 items-center justify-center">
                        {brandIcon && <BrandIcon mark={brandIcon} className="h-4 w-4" />}
                      </span>
                      <span className="hidden text-sm font-medium lg:inline-block">
                        {
                          // Append link name comments here to add translations
                          // t('Weibo')
                          t(l.name)
                        }
                      </span>
                    </a>
                  )
                })}

              {siteConfig.email && (
                <a
                  aria-label={t('Email')}
                  title={t('Email')}
                  href={siteConfig.email}
                  className="flex shrink-0 items-center gap-1.5 rounded p-2 transition-colors duration-150 hover:bg-gray-100 motion-reduce:transition-none dark:text-white dark:hover:bg-gray-800"
                >
                  <Mail className="h-4 w-4" />
                  <span className="hidden text-sm font-medium lg:inline-block">{t('Email')}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Navbar
