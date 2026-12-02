import type { Metadata } from 'next'
import siteConfig from '../../config/site.config'
import { matchProtectedPath } from '../utils/protectedPath'
import Navbar from '../components/Navbar'
import FileListing from '../components/FileListing'
import Footer from '../components/Footer'

export async function generateMetadata(props: PageProps<'/'>): Promise<Metadata> {
  const query = await props.searchParams
  const index = !matchProtectedPath('/', siteConfig.protectedRoutes) && Object.keys(query).length === 0
  return { robots: { index, follow: index } }
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white dark:bg-gray-900">
      <main className="flex w-full flex-1 flex-col bg-gray-50 dark:bg-gray-800">
        <Navbar />
        <div className="mx-auto w-full max-w-5xl px-1 py-4 sm:px-4">
          <FileListing />
        </div>
      </main>

      <Footer />
    </div>
  )
}
