export default defineNuxtConfig({
  compatibilityDate: '2026-12-26',
  modules: ['@nuxt/eslint', '@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/css/main.css', '~/assets/css/wedding.scss'],
  colorMode: {
    preference: 'light',
    fallback: 'light',
  },
  fonts: {
    providers: {
      adobe: false,
      bunny: false,
      fontshare: false,
      google: false,
    },
  },
  eslint: {
    config: {
      stylistic: false,
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#f6efe4' },
      ],
      link: [
        {
          rel: 'icon',
          href: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#e7b15a"/><circle cx="32" cy="32" r="14" fill="#c4533a"/></svg>')}`,
        },
      ],
    },
  },
  routeRules: {
    '/**': {
      headers: {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'content-security-policy':
          "default-src 'self'; img-src 'self' https: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  },
})
