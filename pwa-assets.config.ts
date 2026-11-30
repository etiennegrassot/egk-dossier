import {
  createAppleSplashScreens,
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config'

// Source : assets-src/logo-egk.png (agrandi depuis logo-egk.jpg). Régénérer avec `npm run icons`.
const white = { background: '#ffffff' }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { ...minimal2023Preset.transparent, padding: 0.05, resizeOptions: white },
    maskable: { ...minimal2023Preset.maskable, resizeOptions: white },
    apple: { ...minimal2023Preset.apple, resizeOptions: white },
    appleSplashScreens: createAppleSplashScreens(
      { padding: 0.35, resizeOptions: white, linkMediaOptions: { log: true, addMediaScreen: true, xhtml: false } },
      [
        'iPhone SE 4.7"',
        'iPhone 12 Pro',
        'iPhone 12 Pro Max',
        'iPhone 14 Pro',
        'iPhone 14 Pro Max',
        'iPhone 15 Pro',
        'iPhone 15 Pro Max',
      ],
    ),
  },
  images: ['assets-src/logo-egk.png'],
})
