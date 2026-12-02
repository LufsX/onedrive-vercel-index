'use client'

import { memo, useEffect, useState, type FC } from 'react'
import { Highlight, type PrismTheme } from 'prism-react-renderer'
import Prism from 'prismjs'

const languageAliases: Record<string, string> = {
  'c#': 'csharp',
  'c++': 'cpp',
  cc: 'cpp',
  cjs: 'javascript',
  mjs: 'javascript',
  cts: 'typescript',
  mts: 'typescript',
  jsonc: 'json',
  pyw: 'python',
  patch: 'diff',
  clj: 'clojure',
  cljs: 'clojure',
  cljc: 'clojure',
  conf: 'ini',
  cxx: 'cpp',
  cs: 'csharp',
  dockerfile: 'docker',
  ex: 'elixir',
  exs: 'elixir',
  fs: 'fsharp',
  fsi: 'fsharp',
  fsx: 'fsharp',
  'f#': 'fsharp',
  fish: 'bash',
  gql: 'graphql',
  h: 'c',
  html: 'markup',
  htm: 'markup',
  hpp: 'cpp',
  hs: 'haskell',
  js: 'javascript',
  kt: 'kotlin',
  kts: 'kotlin',
  md: 'markdown',
  make: 'makefile',
  perl: 'perl',
  phtml: 'php',
  php3: 'php',
  php4: 'php',
  php5: 'php',
  pl: 'perl',
  pm: 'perl',
  proto: 'protobuf',
  properties: 'ini',
  py: 'python',
  ps1: 'powershell',
  psm1: 'powershell',
  psd1: 'powershell',
  rb: 'ruby',
  rs: 'rust',
  sc: 'scala',
  sh: 'bash',
  shell: 'bash',
  svg: 'markup',
  tf: 'hcl',
  tfvars: 'hcl',
  text: 'text',
  plaintext: 'text',
  ts: 'typescript',
  vue: 'markup',
  xml: 'markup',
  yml: 'yaml',
  zsh: 'bash',
}

const languageDependencies: Record<string, readonly string[]> = {
  cpp: ['c'],
  tsx: ['jsx', 'typescript'],
  php: ['markup-templating'],
  scala: ['java'],
}

const languageLoaders: Record<string, () => Promise<unknown>> = {
  c: () => import('prismjs/components/prism-c'),
  cpp: () => import('prismjs/components/prism-cpp'),
  java: () => import('prismjs/components/prism-java'),
  bash: () => import('prismjs/components/prism-bash'),
  csharp: () => import('prismjs/components/prism-csharp'),
  python: () => import('prismjs/components/prism-python'),
  typescript: () => import('prismjs/components/prism-typescript'),
  jsx: () => import('prismjs/components/prism-jsx'),
  tsx: () => import('prismjs/components/prism-tsx'),
  rust: () => import('prismjs/components/prism-rust'),
  'markup-templating': () => import('prismjs/components/prism-markup-templating'),
  json: () => import('prismjs/components/prism-json'),
  yaml: () => import('prismjs/components/prism-yaml'),
  toml: () => import('prismjs/components/prism-toml'),
  go: () => import('prismjs/components/prism-go'),
  php: () => import('prismjs/components/prism-php'),
  ruby: () => import('prismjs/components/prism-ruby'),
  kotlin: () => import('prismjs/components/prism-kotlin'),
  swift: () => import('prismjs/components/prism-swift'),
  scala: () => import('prismjs/components/prism-scala'),
  sql: () => import('prismjs/components/prism-sql'),
  graphql: () => import('prismjs/components/prism-graphql'),
  docker: () => import('prismjs/components/prism-docker'),
  ini: () => import('prismjs/components/prism-ini'),
  lua: () => import('prismjs/components/prism-lua'),
  perl: () => import('prismjs/components/prism-perl'),
  r: () => import('prismjs/components/prism-r'),
  dart: () => import('prismjs/components/prism-dart'),
  haskell: () => import('prismjs/components/prism-haskell'),
  elixir: () => import('prismjs/components/prism-elixir'),
  clojure: () => import('prismjs/components/prism-clojure'),
  fsharp: () => import('prismjs/components/prism-fsharp'),
  powershell: () => import('prismjs/components/prism-powershell'),
  makefile: () => import('prismjs/components/prism-makefile'),
  hcl: () => import('prismjs/components/prism-hcl'),
  protobuf: () => import('prismjs/components/prism-protobuf'),
  diff: () => import('prismjs/components/prism-diff'),
  markdown: () => import('prismjs/components/prism-markdown'),
  scss: () => import('prismjs/components/prism-scss'),
  sass: () => import('prismjs/components/prism-sass'),
  less: () => import('prismjs/components/prism-less'),
}

const languageLoads = new Map<string, Promise<boolean>>()

function loadPrismLanguage(language: string): Promise<boolean> {
  if (Prism.languages[language]) return Promise.resolve(true)
  const existing = languageLoads.get(language)
  if (existing) return existing

  const loader = languageLoaders[language]
  if (!loader) return Promise.resolve(false)

  if (typeof globalThis !== 'undefined' && !(globalThis as { Prism?: typeof Prism }).Prism) {
    ;(globalThis as { Prism?: typeof Prism }).Prism = Prism
  }

  const deps = languageDependencies[language] ?? []
  const promise = Promise.all(deps.map(loadPrismLanguage))
    .then(() => loader())
    .then(() => Boolean(Prism.languages[language]))
    .catch(() => {
      languageLoads.delete(language)
      return false
    })

  languageLoads.set(language, promise)
  return promise
}

function resolveLanguage(language?: string) {
  const normalized = language?.trim().toLowerCase() || 'text'
  return languageAliases[normalized] || normalized
}

type CodeBlockProps = {
  code: string
  language?: string
  theme: PrismTheme
  withinPre?: boolean
}

const CodeBlock: FC<CodeBlockProps> = ({ code, language, theme, withinPre = false }) => {
  const resolvedLanguage = resolveLanguage(language)
  const [, setLoadedLanguage] = useState<string | null>(null)
  const needsLoad =
    resolvedLanguage !== 'text' && !Prism.languages[resolvedLanguage] && resolvedLanguage in languageLoaders

  useEffect(() => {
    if (!needsLoad) return
    let active = true
    void loadPrismLanguage(resolvedLanguage).then(loaded => {
      if (active && loaded) setLoadedLanguage(resolvedLanguage)
    })
    return () => {
      active = false
    }
  }, [needsLoad, resolvedLanguage])

  const activeLanguage = Prism.languages[resolvedLanguage] ? resolvedLanguage : 'text'
  const Container = withinPre ? 'div' : 'pre'

  return (
    <Highlight prism={Prism} theme={theme} code={code} language={activeLanguage}>
      {({ className, style, tokens, getLineProps, getTokenProps }) => (
        <Container
          className={className}
          style={withinPre ? { ...style, margin: 0 } : { ...style, margin: 0, overflowX: 'auto', padding: '0.5em' }}
        >
          <code className={`language-${activeLanguage}`} style={{ display: 'block', whiteSpace: 'pre' }}>
            {tokens.map((line, lineIndex) => (
              <span key={lineIndex} {...getLineProps({ line, style: { display: 'block' } })}>
                {line.map((token, tokenIndex) => (
                  <span key={tokenIndex} {...getTokenProps({ token })} />
                ))}
              </span>
            ))}
          </code>
        </Container>
      )}
    </Highlight>
  )
}

export default memo(CodeBlock)
