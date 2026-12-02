import type { Metadata } from 'next'
import siteConfig from '../../../config/site.config'
import { isPasswordFile } from '../../lib/itemPath'
import { matchProtectedPath } from '../../utils/protectedPath'
import Navbar from '../../components/Navbar'
import FileListing from '../../components/FileListing'
import Footer from '../../components/Footer'
import { decodePathSegments } from '../../utils/pathEncoding'

type PageProps = {
  params: Promise<{
    path: string[]
  }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

const internalRoots = new Set(['api', '_next', '_vercel', 'onedrive-vercel-index-oauth'])

function invalidDriveSegment(segment: string): boolean {
  return (
    !segment ||
    /[. ]$|["*:<>?/|]/.test(segment) ||
    segment.includes('\\') ||
    Array.from(segment).some(char => char.charCodeAt(0) < 32)
  )
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params
  const segments = decodePathSegments(params.path)
  const path = '/' + segments.join('/')
  if (
    Object.keys(await props.searchParams).length ||
    internalRoots.has(segments[0].toLowerCase()) ||
    segments.some(invalidDriveSegment) ||
    isPasswordFile(path) ||
    matchProtectedPath(path, siteConfig.protectedRoutes)
  ) {
    return {} // Inherit the layout's generic title and noindex policy.
  }

  const title = segments[segments.length - 1]
  return {
    title,
    openGraph: { title, siteName: siteConfig.title, type: 'website' },
    robots: { index: true, follow: true },
  }
}

export default async function FoldersPage(props: PageProps) {
  const params = await props.params
  const searchParams = await props.searchParams

  const query = {
    path: decodePathSegments(params.path),
    ...searchParams,
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white dark:bg-gray-900">
      <main className="flex w-full flex-1 flex-col bg-gray-50 dark:bg-gray-800">
        <Navbar />
        <div className="mx-auto w-full max-w-5xl px-1 py-4 sm:px-4">
          <FileListing query={query} />
        </div>
      </main>

      <Footer />
    </div>
  )
}
