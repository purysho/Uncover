// Serve the production build at a simulated GitHub Pages project subpath.
// Usage: node scripts/serve-dist.mjs [port] [base]   (defaults: 4300 /Uncover/)
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'

const port = Number(process.argv[2] ?? 4300)
const base = (process.argv[3] ?? '/Uncover/').replace(/\/?$/, '/')
const root = join(process.cwd(), 'dist')

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  if (url.pathname === '/') {
    response.writeHead(302, { location: base })
    response.end()
    return
  }
  if (!url.pathname.startsWith(base)) {
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('Not under the project subpath')
    return
  }
  let relative = decodeURIComponent(url.pathname.slice(base.length))
  if (relative === '' || relative.endsWith('/')) relative += 'index.html'
  const target = normalize(join(root, relative))
  if (target !== root && !target.startsWith(root + sep)) {
    response.writeHead(403)
    response.end('Forbidden')
    return
  }
  if (!existsSync(target) || statSync(target).isDirectory()) {
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('Not found')
    return
  }
  const cache = relative.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
  response.writeHead(200, {
    'content-type': types[extname(target)] ?? 'application/octet-stream',
    'cache-control': cache,
  })
  response.end(readFileSync(target))
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Uncover dist served at http://127.0.0.1:${port}${base}`)
})
