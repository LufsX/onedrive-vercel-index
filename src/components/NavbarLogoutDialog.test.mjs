import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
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
import * as adminErrors from '../utils/adminErrors.ts'

const nodes = (type, props) => ({ ...props, type })

function loadComponent(path, mocks) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const compiled = compileOnce(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  const loaded = { exports: {} }
  new Function('require', 'module', 'exports', compiled)(
    name => {
      assert.ok(mocks[name], name)
      return mocks[name]
    },
    loaded,
    loaded.exports,
  )
  return loaded.exports.default
}

function find(node, type, result = []) {
  if (!node || typeof node !== 'object') return result
  if (Array.isArray(node)) {
    node.forEach(child => find(child, type, result))
    return result
  }
  if (node.type === type) result.push(node)
  find(node.children, type, result)
  find(node.footer, type, result)
  return result
}

function renderDialog({ uploading = false, busy = false, open = true } = {}) {
  const calls = []
  const stored = new Map([['/private', 'password']])
  const previousStorage = globalThis.localStorage
  const previousWindow = globalThis.window
  globalThis.localStorage = {
    getItem: key => stored.get(key) ?? null,
    removeItem: key => {
      calls.push(['remove', key])
      stored.delete(key)
    },
  }
  globalThis.window = { dispatchEvent: event => calls.push(['event', event.detail]) }
  const admin = {
    status: 'authenticated',
    busy,
    uploading,
    logout: async () => {
      calls.push(['logout'])
    },
  }
  const mocks = {
    react: { useState: value => [value, () => {}] },
    'react/jsx-runtime': { jsx: nodes, jsxs: nodes },
    'next/navigation': { useRouter: () => ({ refresh: () => calls.push(['refresh']) }) },
    './AppDialog': { __esModule: true, default: 'app-dialog' },
    './uiStyles': { uiButton: '', uiDangerButton: '' },
    'lucide-react': { KeyRound: 'key', LogOut: 'logout-icon', Trash2: 'trash' },
    'react-hot-toast': { __esModule: true, default: { success: () => {} } },
    './ClientConfigProvider': { useClientConfig: () => ({ siteConfig: { protectedRoutes: ['/private'] } }) },
    './ClientProviders': { useTranslations: () => value => value },
    'next/link': { __esModule: true, default: 'link' },
    '../utils/useAdminSession': { __esModule: true, default: () => admin },
  }
  const Dialog = loadComponent('./NavbarLogoutDialog.tsx', mocks)
  const tree = Dialog({ open, onClose: () => calls.push(['close']), tokenPresent: true })
  return {
    calls,
    tree,
    buttons: find(tree, 'button'),
    restore: () => {
      globalThis.localStorage = previousStorage
      globalThis.window = previousWindow
    },
  }
}

test('administrator logout and folder token clearing are independent', async () => {
  const view = renderDialog()
  try {
    const [logout, clear] = view.buttons
    await logout.onClick()
    assert.deepEqual(view.calls, [['logout'], ['close']])
    view.calls.length = 0
    clear.onClick()
    assert.deepEqual(view.calls, [['remove', '/private'], ['event', '/private'], ['close'], ['refresh']])
  } finally {
    view.restore()
  }
})

test('logout dialog links to password configuration generation', () => {
  const view = renderDialog()
  try {
    const link = find(view.tree, 'link').find(node => node.href === '/onedrive-vercel-index-oauth/step-0?generate=1')
    assert.equal(link.children, 'Generate password configuration')
  } finally {
    view.restore()
  }
})

test('upload disables both logout actions until it finishes', () => {
  const view = renderDialog({ uploading: true })
  try {
    const [logout, clear] = view.buttons
    assert.equal(logout.disabled, true)
    assert.equal(clear.disabled, true)
    assert.deepEqual(view.calls, [])
  } finally {
    view.restore()
  }
})

test('busy logout blocks dismissal and a closed dialog stays available for its leave transition', () => {
  const view = renderDialog({ busy: true, open: false })
  try {
    assert.equal(view.tree.type, 'app-dialog')
    assert.equal(view.tree.open, false)
    assert.equal(view.tree.closeDisabled, true)
    const [logout, , close] = view.buttons
    assert.equal(logout.disabled, true)
    assert.equal(close.disabled, true)
  } finally {
    view.restore()
  }
})

test('shared dialog guards every close entry point and delegates cleanup to afterLeave', () => {
  const calls = []
  const AppDialog = loadComponent('./AppDialog.tsx', {
    react: { Fragment: 'fragment' },
    'react/jsx-runtime': { jsx: nodes, jsxs: nodes },
    '@headlessui/react': {
      Dialog: 'dialog',
      DialogPanel: 'panel',
      DialogTitle: 'title',
      Transition: 'transition',
      TransitionChild: 'transition-child',
    },
    'lucide-react': { X: 'x' },
    './ClientProviders': { useTranslations: () => value => value },
    './uiStyles': { uiIconButton: '', uiPanel: '' },
  })
  const initialFocus = { current: null }
  const props = {
    open: true,
    title: 'Test',
    children: 'Body',
    onClose: () => calls.push('close'),
    afterLeave: () => calls.push('left'),
    initialFocus,
  }
  const busy = AppDialog({ ...props, closeDisabled: true })
  find(busy, 'dialog')[0].onClose()
  find(busy, 'button')[0].onClick()
  assert.deepEqual(calls, [])
  assert.equal(find(busy, 'button')[0].disabled, true)
  assert.equal(find(busy, 'dialog')[0].initialFocus, initialFocus)

  const active = AppDialog(props)
  find(active, 'dialog')[0].onClose()
  find(active, 'button')[0].onClick()
  assert.deepEqual(calls, ['close', 'close'])
  const leaving = AppDialog({ ...props, open: false })
  assert.equal(leaving.show, false)
  assert.equal(find(leaving, 'panel').length, 1)
  leaving.afterLeave()
  assert.deepEqual(calls, ['close', 'close', 'left'])
})

function navbarView(admin = { status: 'authenticated', busy: false }, component = './AdminAccess.tsx') {
  const states = []
  let cursor = 0
  const Navbar = loadComponent(component, {
    react: {
      useState: initial => {
        const index = cursor++
        if (!(index in states)) states[index] = initial
        return [
          states[index],
          value => {
            states[index] = typeof value === 'function' ? value(states[index]) : value
          },
        ]
      },
      useEffect: () => {},
      useCallback: callback => callback,
      useId: () => 'login-form',
      useRef: current => ({ current }),
    },
    'react/jsx-runtime': { jsx: nodes, jsxs: nodes },
    'lucide-react': {
      LogIn: 'login-icon',
      LogOut: 'logout-icon',
      Mail: 'mail-icon',
      Search: 'search-icon',
      Settings2: 'settings-icon',
    },
    'react-hot-toast': { Toaster: 'toaster' },
    'next/link': { __esModule: true, default: 'link' },
    'next/image': { __esModule: true, default: 'image' },
    'next/dynamic': {
      __esModule: true,
      default: loader => (loader.toString().includes('./AdminLoginDialog') ? 'login-dialog' : 'logout-dialog'),
    },
    './ClientConfigProvider': {
      useClientConfig: () => ({ siteConfig: { protectedRoutes: [], links: [], icon: '/icon.png', title: 'Test' } }),
    },
    './ClientProviders': { useTranslations: () => value => value },
    './BrandIconsProvider': { useBrandIcons: () => ({}) },
    './BrandIcon': { __esModule: true, default: 'brand-icon' },
    './AdminAccess': { __esModule: true, default: 'admin-access' },
    './HeaderSearch': { __esModule: true, default: 'header-search' },
    './Navbar.module.css': { __esModule: true, default: {} },
    './SwitchLang': { __esModule: true, default: 'switch-lang' },
    './FeatureBoundary': { __esModule: true, default: 'boundary' },
    './AppDialog': { __esModule: true, default: 'app-dialog' },
    './Loading': { LoadingIcon: 'loading-icon' },
    './uiStyles': { uiButton: '', uiFieldLabel: '', uiInput: '', uiPrimaryButton: '' },
    '../utils/useDeviceOS': { __esModule: true, default: () => 'mac' },
    '../utils/adminErrors': adminErrors,
    '../utils/useAdminSession': { __esModule: true, default: () => admin },
  })
  return (props = { children: 'brand' }) => {
    cursor = 0
    return Navbar(props)
  }
}

test('navbar uses inline search and administrator dialogs retain their lazy content through leave animations', () => {
  const render = navbarView(undefined, './Navbar.tsx')
  const initial = render()
  assert.equal(find(initial, 'header-search').length, 1)
  assert.equal(find(initial, 'app-dialog').length, 0)
  assert.equal(find(initial, 'logout-dialog').length, 0)

  const renderAnonymous = navbarView({ status: 'anonymous', busy: false })
  assert.equal(find(renderAnonymous(), 'login-dialog').length, 0)
  find(renderAnonymous(), 'span')[0].onKeyDown({ key: 'Enter', shiftKey: true, preventDefault() {} })
  const login = find(renderAnonymous(), 'login-dialog')[0]
  assert.equal(login.open, true)
  login.onClose()
  assert.equal(find(renderAnonymous(), 'login-dialog')[0].open, false)

  const renderAdmin = navbarView()
  assert.equal(find(renderAdmin(), 'logout-dialog').length, 0)
  find(renderAdmin(), 'span')[0].onKeyDown({ key: 'Enter', shiftKey: true, preventDefault() {} })
  const logout = find(renderAdmin(), 'logout-dialog')[0]
  assert.equal(logout.open, true)
  logout.onClose()
  assert.equal(find(renderAdmin(), 'logout-dialog')[0].open, false)
})

test('administrator login shows safe detailed errors without exposing password regeneration', async () => {
  for (const [failure, expected] of [
    ['Incorrect administrator password.', 'Incorrect administrator password.'],
    ['Redis is not configured. Set REDIS_URL and redeploy.', 'Redis is not configured. Set REDIS_URL and redeploy.'],
    ['https://secret.example/password', 'Administrator login failed.'],
  ]) {
    const render = navbarView(
      {
        status: 'anonymous',
        busy: false,
        login: async () => {
          throw new Error(failure)
        },
      },
      './AdminLoginDialog.tsx',
    )
    const props = { open: true, onClose: () => {}, tokenPresent: false, onOpenLogout: () => {} }
    const form = find(render(props), 'form')[0]
    await form.onSubmit({ preventDefault() {} })
    assert.equal(find(render(props), 'p').find(node => node.role === 'alert').children, expected)
    assert.equal(
      find(render(props), 'link').some(node => node.href === '/onedrive-vercel-index-oauth/step-0?generate=1'),
      false,
    )
  }
})

test('login keeps its password until afterLeave and blocks closing or submitting while busy', async () => {
  let loginCalls = 0
  let open = true
  const admin = {
    status: 'anonymous',
    busy: false,
    login: async () => {
      loginCalls++
    },
  }
  const render = navbarView(admin, './AdminLoginDialog.tsx')
  const props = () => ({
    open,
    onClose: () => {
      open = false
    },
    tokenPresent: false,
    onOpenLogout: () => {},
  })
  find(render(props()), 'input')[0].onChange({ target: { value: 'test-password' } })

  admin.busy = true
  const busy = find(render(props()), 'app-dialog')[0]
  busy.onClose()
  await find(busy, 'form')[0].onSubmit({ preventDefault() {} })
  assert.equal(open, true)
  assert.equal(find(render(props()), 'app-dialog')[0].open, true)
  assert.equal(loginCalls, 0)
  assert.equal(
    find(busy, 'button').find(button => button.type === 'button' && button.form).form,
    find(busy, 'form')[0].id,
  )

  admin.busy = false
  find(render(props()), 'app-dialog')[0].onClose()
  assert.equal(open, false)
  const leaving = find(render(props()), 'app-dialog')[0]
  assert.equal(leaving.open, false)
  assert.equal(find(leaving, 'input')[0].value, 'test-password')
  leaving.afterLeave()
  assert.equal(find(render(props()), 'input')[0].value, '')
})
