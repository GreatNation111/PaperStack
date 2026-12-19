import { defineConfig, loadEnv, type Plugin } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { vercelApiDevPlugin } from './vite.api-plugin'
import siteConfig from './site.config.json'

const SITE_ORIGIN = siteConfig.origin
const SITE_INDEXABLE_PAGES = siteConfig.indexablePages

function siteHtmlPlugin(indexableBuild: boolean, isBuild: boolean): Plugin {
  let projectRoot = process.cwd()
  let outputDirectory = 'dist'

  return {
    name: 'paperstack-site-html',
    configResolved(config) {
      projectRoot = config.root
      outputDirectory = config.build.outDir
    },
    transformIndexHtml(html) {
      const canonical = indexableBuild ? `<link rel="canonical" href="${SITE_ORIGIN}/" />` : ''
      return html
        .replaceAll('__SITE_ORIGIN__', SITE_ORIGIN)
        .replace('__ROBOTS_DIRECTIVE__', indexableBuild ? 'index, follow' : 'noindex, nofollow')
        .replace('<!-- SITE_CANONICAL -->', canonical)
    },
    async writeBundle(options) {
      if (!isBuild) return
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(projectRoot, outputDirectory)
      const source = await readFile(path.join(outDir, 'index.html'), 'utf8')

      for (const [route, page] of Object.entries(SITE_INDEXABLE_PAGES)) {
        if (route === '/') continue
        const canonicalUrl = `${SITE_ORIGIN}${route}`
        const escapedTitle = page.title
          .replaceAll('&', '&amp;')
          .replaceAll('"', '&quot;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
        const routeHtml = source
          .replace(/<title>[^<]*<\/title>/, `<title>${escapedTitle}</title>`)
          .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${page.description}" />`)
          .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${canonicalUrl}" />`)
          .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapedTitle}">`)
          .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${page.description}">`)
          .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${canonicalUrl}">`)
          .replace(/<meta name="twitter:url" content="[^"]*">/, `<meta name="twitter:url" content="${canonicalUrl}">`)
          .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${escapedTitle}">`)
          .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${page.description}">`)

        const routeFile = path.join(outDir, route.slice(1), 'index.html')
        await mkdir(path.dirname(routeFile), { recursive: true })
        await writeFile(routeFile, routeHtml)
      }

      const noindexHtml = source
        .replace('<meta name="robots" content="index, follow" />', '<meta name="robots" content="noindex, nofollow" />')
        .replace(/<link rel="canonical" href="[^"]*" \/>/, '')
        .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
      await writeFile(path.join(outDir, 'noindex.html'), noindexHtml)

      const siteFilesUrl = pathToFileURL(path.join(projectRoot, 'scripts/publicSite.mjs')).href
      const { robotsTxt, sitemapXml } = await import(siteFilesUrl) as {
        robotsTxt: () => string
        sitemapXml: () => string
      }
      await writeFile(path.join(outDir, 'robots.txt'), robotsTxt())
      await writeFile(path.join(outDir, 'sitemap.xml'), sitemapXml())
    },
  }
}

function versionManifestPlugin(buildId: string): Plugin {
  const payload = JSON.stringify({
    buildId,
    builtAt: new Date().toISOString(),
  })

  return {
    name: 'paperstack-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        res.end(payload)
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      })
    },
  }
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }

  const buildId = String(Date.now())
  const indexableBuild = mode === 'production' && process.env.VERCEL_ENV !== 'preview'

  return {
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
    __SITE_INDEXABLE_BUILD__: JSON.stringify(indexableBuild),
  },
  plugins: [
    versionManifestPlugin(buildId),
    siteHtmlPlugin(indexableBuild, command === 'build'),
    vercelApiDevPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        id: '/',
        name: 'PaperStack',
        short_name: 'PaperStack',
        description: 'Your Ultimate Past Questions Repository',
        // Installed apps open the shell, not the marketing page. `/` stays the
        // canonical public URL. Sessions that still launch `/` are diverted
        // before paint by the inline script in index.html. Keep `id` stable
        // so an existing install is the same app.
        start_url: '/splash',
        scope: '/',
        theme_color: '#0A2540',
        background_color: '#0F1115',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      // Ensure SW never intercepts Firebase Auth handlers/iframes
      workbox: {
        // The in-app Refresh action sends SKIP_WAITING once the user is ready.
        skipWaiting: false,
        clientsClaim: true,
        // Remove outdated precache entries so old hashed filenames don't linger
        cleanupOutdatedCaches: true,
        // Public pages are fetched from the network. The app shell for signed-in routes is noindex.html.
        navigateFallback: '/noindex.html',
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2}'],
        globIgnores: [
          '**/version.json',
          'index.html',
          '**/*pdf.worker*',
          '**/pdfjs-*.js',
          '**/tiptap-vendor-*.js',
          '**/mammoth-*.js',
          '**/docx-*.js',
          '**/schools/**',
          '**/yabatech/**',
          '**/unn/**',
          '**/landing/**',
          '**/404.html',
          '**/privacy/**',
          '**/terms/**',
          '**/copyright/**',
          '**/refunds/**',
          '**/tos/**',
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB – pdf.worker.min.mjs is ~1.5MB
        // Do not apply SPA navigation fallback to proxied Firebase helpers.
        navigateFallbackDenylist: [/^\/__\//, /^\/api\//, /^\/version\.json$/],
        navigateFallbackAllowlist: [
          /^\/admin(?:\/.*)?$/,
          /^\/home(?:\/.*)?$/,
          /^\/explore(?:\/.*)?$/,
          /^\/library(?:\/.*)?$/,
          /^\/profile(?:\/.*)?$/,
          /^\/notifications(?:\/.*)?$/,
          /^\/past-questions(?:\/.*)?$/,
          /^\/view-paper(?:\/.*)?$/,
          /^\/course(?:\/.*)?$/,
          /^\/timetable(?:\/.*)?$/,
          /^\/premium(?:\/.*)?$/,
          /^\/payment(?:\/.*)?$/,
          /^\/repeated-questions(?:\/.*)?$/,
          /^\/academic(?:\/.*)?$/,
          /^\/calculator(?:\/.*)?$/,
          /^\/help(?:\/.*)?$/,
          /^\/welcome(?:\/.*)?$/,
          /^\/signin(?:\/.*)?$/,
          /^\/signup(?:\/.*)?$/,
          /^\/setup(?:\/.*)?$/,
          /^\/splash(?:\/.*)?$/,
          /^\/ai-preview(?:\/.*)?$/,
          /^\/stacky(?:\/.*)?$/,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /pdf\.worker|\/pdfjs-|tiptap-vendor|mammoth|docx-/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'heavy-asset-runtime',
            },
          },
          {
            urlPattern: ({ url }) => url.pathname === '/version.json',
            handler: 'NetworkOnly',
            options: {
              cacheName: 'version-check-bypass',
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
            options: {
              cacheName: 'api-bypass',
            },
          },
          {
            // Same-origin /__/auth and /__/firebase are reverse-proxied in production.
            // Never cache them or let the service worker answer with the SPA shell.
            urlPattern: ({ url }) => url.pathname.startsWith('/__/'),
            handler: 'NetworkOnly',
            options: {
              cacheName: 'firebase-reserved-bypass',
            },
          },
          {
            // Bypass cross-origin Firebase Auth handler/iframe
            urlPattern: /^https?:\/\/([a-zA-Z0-9-]+\.)?firebaseapp\.com\/__\/auth\/.*/i,
            handler: 'NetworkOnly',
            options: {
              cacheName: 'firebase-auth-bypass',
            },
          },
          {
            // As a safeguard, bypass all requests to *.firebaseapp.com
            urlPattern: /^https?:\/\/([a-zA-Z0-9-]+\.)?firebaseapp\.com\/.*/i,
            handler: 'NetworkOnly',
            options: {
              cacheName: 'firebaseapp-bypass',
            },
          },
        ],
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;

          if (id.includes('node_modules/pdfjs-dist')) return 'pdfjs';
          if (id.includes('node_modules/@tiptap/')) {
            return 'tiptap-vendor';
          }
          if (
            id.includes('node_modules/jszip') ||
            id.includes('node_modules/pako') ||
            id.includes('node_modules/readable-stream')
          ) {
            return 'docx-zip-vendor';
          }
          if (
            id.includes('node_modules/@xmldom') ||
            id.includes('node_modules/xmlbuilder') ||
            id.includes('node_modules/underscore') ||
            id.includes('node_modules/bluebird') ||
            id.includes('node_modules/argparse') ||
            id.includes('node_modules/base64-js') ||
            id.includes('node_modules/dingbat-to-unicode') ||
            id.includes('node_modules/lop') ||
            id.includes('node_modules/path-is-absolute')
          ) {
            return 'docx-support-vendor';
          }
          if (id.includes('node_modules/mammoth')) {
            return 'mammoth';
          }
          if (id.includes('node_modules/firebase/app')) return 'firebase-core';
          if (id.includes('node_modules/firebase/auth')) return 'firebase-auth';
          if (id.includes('node_modules/firebase/firestore')) return 'firebase-firestore';
          if (id.includes('node_modules/firebase/storage')) return 'firebase-storage';
          if (id.includes('node_modules/firebase/messaging')) return 'firebase-messaging';
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react') || id.includes('node_modules/motion') || id.includes('node_modules/recharts')) {
            return 'ui-vendor';
          }
          return undefined;
        }
      }
    }
  },
  ssr: {
    external: ['firebase-admin'],
  },
  }
})
