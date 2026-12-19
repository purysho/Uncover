// Captures the real-app screenshots shown on the front page (public/screenshots).
// They are taken from the production build served at the /Uncover/ subpath, so
// the gallery always shows the actual interface rather than a mock-up.
//
// Usage: npm run build && npm run capture:screenshots
// Needs the Playwright Chromium browser (npx playwright install chromium).
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const PORT = 4310
const BASE = '/Uncover/'
const OUT = join(process.cwd(), 'public', 'screenshots')
const APP_URL = `http://127.0.0.1:${PORT}${BASE}`

mkdirSync(OUT, { recursive: true })

const server = spawn(process.execPath, ['scripts/serve-dist.mjs', String(PORT), BASE], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
await once(server.stdout, 'data')

const browser = await chromium.launch()

/** Opens the app in a fresh context, so no saved deck or settings leak in. */
async function openApp(viewport, deviceScaleFactor = 1) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    locale: 'en-GB',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.goto(APP_URL)
  // Runs in the page: wait for webfonts so text is not captured mid-swap.
  await page.evaluate('document.fonts.ready')
  return page
}

async function shoot(page, name) {
  const path = join(OUT, name)
  // Notices ("Offline ready…", "Added…") are transient; keep them out of the gallery.
  const dismiss = page.locator('[data-testid="notice"] .notice-close')
  for (let attempt = 0; attempt < 3 && (await dismiss.count()) > 0; attempt += 1) {
    await dismiss.first().click()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(350)
  await page.screenshot({ path, type: 'jpeg', quality: 86 })
  console.log(`${name}: ${Math.round(statSync(path).size / 1024)} kB`)
}

try {
  // 1. Editor with the three sample pictures loaded.
  const desktop = await openApp({ width: 1280, height: 820 })
  await desktop.getByTestId('open-samples').click()
  await desktop.getByTestId('deck-item-2').waitFor()
  await shoot(desktop, 'editor.jpg')

  // 2. Stage in manual mode: a few tiles revealed and the hint showing.
  await desktop.getByTestId('present-button').click()
  await desktop.getByTestId('stage').waitFor()
  for (let i = 0; i < 5; i += 1) await desktop.getByTestId('reveal-next').click()
  await desktop.getByTestId('hint-toggle').click()
  await desktop.getByTestId('stage-hint').waitFor()
  await shoot(desktop, 'stage.jpg')
  await desktop.context().close()

  // 3. The same stage on a phone viewport (captured at 2x for sharp text).
  const phone = await openApp({ width: 390, height: 844 }, 2)
  await phone.getByTestId('play-sample').click()
  await phone.getByTestId('stage').waitFor()
  for (let i = 0; i < 3; i += 1) await phone.getByTestId('reveal-next').click()
  await phone.getByTestId('hint-toggle').click()
  await phone.getByTestId('stage-hint').waitFor()
  await shoot(phone, 'phone.jpg')
  await phone.context().close()
} finally {
  await browser.close()
  server.kill()
}
