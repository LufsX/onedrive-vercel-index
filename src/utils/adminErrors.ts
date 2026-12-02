import type { Translate } from '../components/ClientProviders'

const defaultMessage = 'Administrator login failed.'

// These messages are translation keys, never text supplied by the server.
const errorMessages = new Map<string, string>([
  ['invalid_credentials', 'Incorrect administrator password.'],
  ['invalid_origin', 'Administrator requests must come from the same origin.'],
  ['https_required', 'Administrator login requires HTTPS.'],
  ['invalid_request', 'Administrator request was rejected. Reload this page and try again.'],
  ['rate_limited', 'Too many requests. Try again later.'],
  ['redis_not_configured', 'Redis is not configured. Set REDIS_URL and redeploy.'],
  ['redis_invalid_url', 'Redis URL configuration is invalid. Check REDIS_URL and redeploy.'],
  ['redis_unavailable', 'Redis is unavailable. Try again later.'],
  ['auth_unavailable', 'Administrator authentication is unavailable. Try again later.'],
  [
    'invalid_admin_configuration',
    'Administrator password configuration is invalid. Generate a new configuration and redeploy.',
  ],
  ['admin_not_configured', 'Administrator password is not configured. Generate a configuration and redeploy.'],
])
const knownMessages = new Set([defaultMessage, ...errorMessages.values()])

export async function readAdminError(response: Response, fallback = defaultMessage): Promise<string> {
  try {
    const data: unknown = await response.json()
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      for (const field of ['error', 'code']) {
        if (!Object.prototype.hasOwnProperty.call(data, field)) continue
        const code = (data as Record<string, unknown>)[field]
        if (typeof code === 'string') {
          const message = errorMessages.get(code)
          if (message) return message
        }
      }
    }
  } catch {
    // Empty, malformed, or unreadable bodies must not expose upstream response text.
  }

  if (response.status === 429) return errorMessages.get('rate_limited')!
  if (response.status === 503) return errorMessages.get('auth_unavailable')!
  return fallback
}

export function getAdminErrorMessage(failure: unknown, fallback = defaultMessage): string {
  try {
    const message = failure && typeof failure === 'object' && 'message' in failure ? failure.message : failure
    if (typeof message === 'string' && knownMessages.has(message)) return message
  } catch {
    // Treat unreadable exception objects like any other unknown failure.
  }
  return fallback
}

// Administrator failures travel as fixed message strings that double as translation
// keys. Anything outside this list renders as the generic login failure, so a server
// response can never put its own text on the page.
export function adminErrorText(t: Translate, message: string): string {
  switch (message) {
    case 'Incorrect administrator password.':
      return t('Incorrect administrator password.')
    case 'Administrator requests must come from the same origin.':
      return t('Administrator requests must come from the same origin.')
    case 'Administrator login requires HTTPS.':
      return t('Administrator login requires HTTPS.')
    case 'Administrator request was rejected. Reload this page and try again.':
      return t('Administrator request was rejected. Reload this page and try again.')
    case 'Too many requests. Try again later.':
      return t('Too many requests. Try again later.')
    case 'Redis is not configured. Set REDIS_URL and redeploy.':
      return t('Redis is not configured. Set REDIS_URL and redeploy.')
    case 'Redis URL configuration is invalid. Check REDIS_URL and redeploy.':
      return t('Redis URL configuration is invalid. Check REDIS_URL and redeploy.')
    case 'Redis is unavailable. Try again later.':
      return t('Redis is unavailable. Try again later.')
    case 'Administrator authentication is unavailable. Try again later.':
      return t('Administrator authentication is unavailable. Try again later.')
    case 'Administrator password configuration is invalid. Generate a new configuration and redeploy.':
      return t('Administrator password configuration is invalid. Generate a new configuration and redeploy.')
    case 'Administrator password is not configured. Generate a configuration and redeploy.':
      return t('Administrator password is not configured. Generate a configuration and redeploy.')
    case 'Could not generate administrator configuration.':
      return t('Could not generate administrator configuration.')
    case 'Passwords do not match.':
      return t('Passwords do not match.')
    default:
      return t('Administrator login failed.')
  }
}
