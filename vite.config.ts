import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const full = join(directory, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

/**
 * Static hosts such as GitHub Pages cannot set response headers, so the
 * production policy is injected as a meta tag at build time only. The Vite dev
 * server relies on inline scripts and is deliberately left without it.
 */
function productionCsp(): Plugin {
  return {
    name: 'uncover-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: PRODUCTION_CSP },
            injectTo: 'head-prepend',
          },
        ],
      }
    },
  }
}

/**
 * Inject the precache list and a content-derived build id into dist/sw.js.
 * Only Uncover-owned caches use the 'uncover-shell-' prefix.
 */
function serviceWorkerManifest(): Plugin {
  return {
    name: 'uncover-service-worker-manifest',
    apply: 'build',
    closeBundle() {
      const outDir = join(process.cwd(), 'dist')
      const swPath = join(outDir, 'sw.js')
      let template: string
      try {
        template = readFileSync(swPath, 'utf8')
      } catch {
        return
      }
      const files = walk(outDir)
        .map((file) => relative(outDir, file).split(sep).join('/'))
        .filter((file) => file !== 'sw.js')
        .sort()
      const hash = createHash('sha256')
      for (const file of files) {
        hash.update(file)
        hash.update(readFileSync(join(outDir, file)))
      }
      const buildId = hash.digest('hex').slice(0, 12)
      const next = template
        .replace('__UNCOVER_BUILD__', buildId)
        .replace('__UNCOVER_PRECACHE_JSON__', JSON.stringify(['./', ...files.map((file) => `./${file}`)]))
      writeFileSync(swPath, next)
    },
  }
}

// A relative base keeps one build valid at /Uncover/ on GitHub Pages, at the
// preview root, and at the app://uncover/ origin used by the desktop shell.
export default defineConfig({
  base: './',
  plugins: [react(), productionCsp(), serviceWorkerManifest()],
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
