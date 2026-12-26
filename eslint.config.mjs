import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  ignores: [
    '.output/**',
    '.nuxt/**',
    'node_modules/**',
    'playwright-report/**',
    'test-results/**',
    'data/**',
  ],
  rules: {
    'vue/no-v-html': 'off',
    'vue/html-self-closing': [
      'warn',
      { html: { void: 'always', normal: 'always', component: 'always' } },
    ],
  },
})
