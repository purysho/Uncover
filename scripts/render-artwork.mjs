// Rasterise the authored SVG artwork in scripts/artwork into the bundled assets.
// Usage: node scripts/render-artwork.mjs
import { Resvg } from '@resvg/resvg-js'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const jobs = [
  ['bicycle.svg', 'public/samples/bicycle.png', 1200, 750],
  ['apple.svg', 'public/samples/apple.png', 1200, 750],
  ['fire-engine.svg', 'public/samples/fire-engine.png', 1200, 750],
  ['icon.svg', 'public/icons/favicon-64.png', 64, 64],
  ['icon.svg', 'public/icons/icon-192.png', 192, 192],
  ['icon.svg', 'public/icons/icon-512.png', 512, 512],
  ['icon.svg', 'build/icon.png', 512, 512],
  ['icon-maskable.svg', 'public/icons/icon-512-maskable.png', 512, 512],
  ['social-preview.svg', 'public/icons/social-preview.png', 1280, 640],
]

for (const [source, target, width, height] of jobs) {
  const svg = readFileSync(join(root, 'scripts/artwork', source))
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0,0,0,0)',
  })
  const rendered = resvg.render()
  const outPath = join(root, target)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, rendered.asPng())
  console.log(`rendered ${target} (${rendered.width}x${rendered.height}, requested ${width}x${height})`)
}
