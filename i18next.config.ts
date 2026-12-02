import { defineConfig } from 'i18next-cli'

export default defineConfig({
  locales: ['de-DE', 'en', 'es', 'zh-CN', 'hi', 'id', 'tr-TR', 'zh-TW'],
  extract: {
    input: ['src/**/*.{ts,tsx}'],
    output: 'public/locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
    // English source text is the key, so it is also the reference catalogue.
    primaryLanguage: 'en',
    defaultValue: (key, _namespace, language) => (language === 'en' ? key : ''),
    keySeparator: false,
    nsSeparator: false,
    contextSeparator: '——',
    pluralSeparator: '——',
    functions: ['t', '*.t'],
    transComponents: ['Trans'],
    sort: true
  },
  types: {
    input: ['public/locales/en/*.json'],
    output: 'src/types/i18next.d.ts'
  }
})
