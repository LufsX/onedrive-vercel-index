import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import React from 'react'
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

// Transpiling dominates fixture setup, so compile each source once per test file.
const transpileCache = new Map()
function compileOnce(source, config) {
  const key = JSON.stringify(config ?? {}) + '\u0000' + source
  let output = transpileCache.get(key)
  if (output === undefined) {
    output = ts.transpileModule(source, config).outputText
    transpileCache.set(key, output)
  }
  return { outputText: output }
}
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'

const require = createRequire(import.meta.url)
let content = ''
const passthrough = ({ children }) => React.createElement('div', null, children)
const mocks = {
  'react-markdown': { default: ReactMarkdown },
  'remark-gfm': { default: remarkGfm },
  'remark-math': { default: remarkMath },
  'rehype-katex': { default: rehypeKatex },
  'katex/dist/katex.min.css': {},
  '../../styles/markdown-github.css': {},
  '../../utils/rawFileUrl': { rawFileUrl: path => path },
  '../../utils/protectedRouteHandler': { getStoredToken: () => null },
  '../../utils/fetchOnMount': { default: () => ({ response: content, error: null, validating: false }) },
  '../ClientProviders': { useTranslations: () => text => text },
  '../ClientConfigProvider': { useClientConfig: () => ({ siteConfig: { protectedRoutes: [] } }) },
  '../FourOhFour': { default: () => null },
  '../Loading': { default: () => null },
  '../DownloadBtnGtoup': { default: () => null },
  './Containers': { PreviewContainer: passthrough, DownloadBtnContainer: passthrough },
  './PreviewToolbar': { default: () => null },
}
const mathImports = new Set()
function loadPreviewModule(name) {
  const source = readFileSync(new URL(name + '.tsx', import.meta.url), 'utf8')
  const compiled = compileOnce(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  const loadedModule = { exports: {} }
  new Function('require', 'module', 'exports', compiled)(id => {
    if (id === './MarkdownMath') return loadPreviewModule(id)
    if (id === 'rehype-katex' || id === 'katex/dist/katex.min.css') mathImports.add(id)
    return Object.hasOwn(mocks, id) ? { __esModule: true, ...mocks[id] } : require(id)
  }, loadedModule, loadedModule.exports)
  return loadedModule.exports
}
const MarkdownPreview = loadPreviewModule('./MarkdownPreview').default

function preview(markdown, standalone = true) {
  content = markdown
  return React.createElement(MarkdownPreview, {
    file: { name: 'test.md' },
    path: '/folder/test.md',
    standalone,
  })
}

function render(markdown) {
  return renderToStaticMarkup(preview(markdown))
}

test('shows code while syntax highlighting loads', () => {
  const html = render('```js\nconst answer = 42\n```')
  assert.match(html, /const answer = 42/)
})

test('drops untrusted HTML and unsafe Markdown URLs', () => {
  const html = render(`<script>alert(1)</script>

<img src=x onerror="alert(2)">

<svg><script>alert(3)</script></svg>

<iframe srcdoc="<script>alert(4)</script>"></iframe>

[unsafe](javascript:alert%281%29)

![unsafe](javascript:alert%281%29)`)
  assert.doesNotMatch(html, /<script|<svg|<iframe|onerror|javascript:/i)
})

test('literal math examples in README prose and code leave KaTeX unloaded', async () => {
  const html = renderToStaticMarkup(preview('Price $5.\n\n\\$escaped\\$ and `$x$`.\n\n~~~js\n```math $x$\n~~~', false))
  assert.match(html, /<code>\$x\$<\/code>/)
  await Promise.resolve()
  assert.equal(mathImports.size, 0)
})

test('renders Markdown, GFM, relative URLs and inline and display math', async () => {
  const stream = await renderToReadableStream(preview(`# Heading

**bold** and ~~removed~~ and [link](docs/page.md)

![image](images/a.png)

Inline $x^2$.

$$
y = x + 1
$$

~~~math
z = 3
~~~

$\\href{javascript:alert(1)}{unsafe}$`))
  await stream.allReady
  const html = await new Response(stream).text()
  assert.doesNotMatch(html, /href="javascript:/i)
  assert.equal(html.match(/class="katex-display"/g)?.length, 2)
  assert.equal(mathImports.size, 2)
  assert.match(html, /<h1>Heading<\/h1>/)
  assert.match(html, /<strong>bold<\/strong>/)
  assert.match(html, /<del>removed<\/del>/)
  assert.match(html, /href="\/folder\/docs\/page.md"/)
  assert.match(html, /src="\/folder\/images\/a.png"/)
  assert.match(html, /class="katex"/)
  assert.match(html, /class="katex-display"/)
})
