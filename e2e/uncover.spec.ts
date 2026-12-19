import { expect, test, type Page } from '@playwright/test'
import { makePng } from './fixtures'

const externalRequests: string[] = []

test.beforeEach(async ({ page }) => {
  externalRequests.length = 0
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('http://127.0.0.1:4300/') && !url.startsWith('blob:') && !url.startsWith('data:')) {
      externalRequests.push(url)
    }
  })
})

test.afterEach(() => {
  expect(externalRequests, 'no requests may leave the app origin').toEqual([])
})

const startSample = async (page: Page) => {
  await page.goto('./')
  await page.getByTestId('play-sample').click()
  await expect(page.getByTestId('stage')).toBeVisible()
}

test('first launch at /Uncover/ shows the empty state, then one-click sample starts a playable stage', async ({ page }) => {
  const failed: string[] = []
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`)
  })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Start with a picture' })).toBeVisible()
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')

  // The front page offers direct one-click installer links for each platform.
  const releaseBase = 'https://github.com/purysho/Uncover/releases/latest/download/'
  await expect(page.getByTestId('install-panel')).toBeVisible()
  await expect(page.getByTestId('install-windows')).toHaveAttribute('href', `${releaseBase}Uncover-Windows-x64.exe`)
  await expect(page.getByTestId('install-mac')).toHaveAttribute('href', `${releaseBase}Uncover-macOS-arm64.dmg`)
  await expect(page.getByTestId('install-mac-alt')).toHaveAttribute('href', `${releaseBase}Uncover-macOS-x64.dmg`)
  await expect(page.getByTestId('install-linux')).toHaveAttribute('href', `${releaseBase}Uncover-Linux-x64.AppImage`)
  await expect(page.getByTestId('install-linux-alt')).toHaveAttribute('href', `${releaseBase}Uncover-Linux-x64.deb`)
  await expect(page.getByTestId('downloads-pending')).toHaveCount(0)
  await page.getByTestId('play-sample').click()

  const stage = page.getByTestId('stage')
  await expect(stage).toBeVisible()
  await expect(page.getByTestId('tile-layer').locator('.tile-button')).toHaveCount(16)
  await expect(page.getByTestId('answer-panel')).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Picture for the guessing activity' })).toBeVisible()
  // The sample image loaded from the /Uncover/ subpath.
  const image = page.getByRole('img', { name: 'Picture for the guessing activity' })
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1200)
  expect(failed).toEqual([])
  expect(page.url()).toContain('/Uncover/')
})

test('manual mode reveals a clicked tile once and keeps the mask aligned with the picture', async ({ page }) => {
  await startSample(page)
  await page.getByTestId('tile-0').click()
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
  await expect(page.getByTestId('tile-0')).toHaveCount(0)
  await expect(page.getByTestId('progress-announcer')).toContainText('1 of 16')

  const board = await page.locator('.stage-frame .picture-board').boundingBox()
  const layer = await page.getByTestId('tile-layer').boundingBox()
  expect(board).not.toBeNull()
  expect(layer).not.toBeNull()
  expect(Math.abs((board?.x ?? 0) - (layer?.x ?? 0))).toBeLessThan(1.5)
  expect(Math.abs((board?.y ?? 0) - (layer?.y ?? 0))).toBeLessThan(1.5)
  expect(Math.abs((board?.width ?? 0) - (layer?.width ?? 0))).toBeLessThan(1.5)
  expect(Math.abs((board?.height ?? 0) - (layer?.height ?? 0))).toBeLessThan(1.5)
  const ratio = (board?.width ?? 1) / (board?.height ?? 1)
  expect(Math.abs(ratio - 1200 / 750)).toBeLessThan(0.02)

  // Resize and confirm the mask still tracks the displayed image rectangle.
  await page.setViewportSize({ width: 900, height: 640 })
  await expect.poll(async () => {
    const nextBoard = await page.locator('.stage-frame .picture-board').boundingBox()
    const nextLayer = await page.getByTestId('tile-layer').boundingBox()
    return Math.abs((nextBoard?.width ?? 0) - (nextLayer?.width ?? 0))
  }).toBeLessThan(1.5)
})

test('hint, answer and description stay hidden until revealed; completion and undo behave', async ({ page }) => {
  await startSample(page)
  await expect(page.getByText('A red bicycle')).toHaveCount(0)
  await expect(page.getByTestId('description-text')).toHaveCount(0)

  await page.getByTestId('hint-toggle').click()
  await expect(page.getByTestId('stage-hint')).toContainText('It has two wheels')
  await page.getByTestId('answer-toggle').click()
  await expect(page.getByTestId('answer-text')).toContainText('A red bicycle')
  await page.getByText('Picture description').click()
  await expect(page.getByTestId('description-text')).toContainText('red bicycle')

  await page.getByTestId('reveal-all').click()
  await expect(page.getByTestId('stage-complete')).toBeVisible()
  await expect(page.getByTestId('stage-progress')).toContainText('16 of 16 revealed')
  await expect(page.getByTestId('reveal-next')).toBeDisabled()
  await expect(page.locator('.tile-button')).toHaveCount(0)

  // Undo after completion restores a playable state.
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('stage-progress')).toContainText('15 of 16 revealed')
  await expect(page.locator('.tile-button')).toHaveCount(1)
  await expect(page.getByTestId('reveal-next')).toBeEnabled()
  await expect(page.getByTestId('stage-complete')).toHaveCount(0)
})

test('keyboard shortcuts reveal, undo, navigate, toggle hints and answers, and leave inputs alone', async ({ page }) => {
  await startSample(page)
  await page.keyboard.press('Space')
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 16 revealed')
  await page.keyboard.press('u')
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
  await page.keyboard.press('h')
  await expect(page.getByTestId('stage-hint')).toBeVisible()
  await page.keyboard.press('h')
  await expect(page.getByTestId('stage-hint')).toHaveCount(0)
  await page.keyboard.press('a')
  await expect(page.getByTestId('answer-text')).toContainText('A red bicycle')
  await page.keyboard.press('a')
  await expect(page.getByTestId('answer-panel')).toHaveCount(0)

  await page.keyboard.press('n')
  await expect(page.getByTestId('stage-question')).toContainText('What could this be?')
  await page.keyboard.press('p')
  await expect(page.getByTestId('stage-question')).toContainText('What do you think is in the picture?')

  await page.keyboard.press('r')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')

  // Help dialog: keys are not hijacked while it is open.
  await page.getByRole('button', { name: 'Shortcuts and help' }).click()
  await expect(page.getByRole('dialog')).toContainText('How Uncover works')
  await page.keyboard.press('a')
  await expect(page.getByTestId('answer-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Esc leaves the stage when not fullscreen.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('stage')).toHaveCount(0)
  await expect(page.getByTestId('editor')).toBeVisible()
})

test('arrows move focus between covered tiles and Space reveals the focused tile in manual mode', async ({ page }) => {
  await startSample(page)
  const firstCovered = page.locator('.tile-button[tabindex="0"]')
  await firstCovered.focus()
  const startLabel = await firstCovered.getAttribute('aria-label')
  await page.keyboard.press('ArrowRight')
  const movedLabel = await page.locator('.tile-button:focus').getAttribute('aria-label')
  expect(movedLabel).not.toBe(startLabel)
  await page.keyboard.press('Space')
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
})

test('random mode is deterministic for a seed and reveals every tile once', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('open-samples').click()
  await page.getByRole('radio', { name: 'Random' }).check()
  const seed = await page.getByTestId('seed-value').textContent()
  await page.getByTestId('present-button').click()

  const firstTwo: string[] = []
  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId('reveal-next').click()
    const labels = await page.locator('.tile-button').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
    const revealedOrder = (await page.getByTestId('stage-progress').textContent()) ?? ''
    firstTwo.push(`${revealedOrder}|${labels.slice(0, 4).join(',')}`)
  }
  // Replay with the same seed after leaving and re-entering the stage.
  await page.getByRole('button', { name: 'Exit stage' }).click()
  await expect(page.getByTestId('seed-value')).toHaveText(seed ?? '')
  await page.getByTestId('present-button').click()
  const replayTwo: string[] = []
  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId('reveal-next').click()
    const labels = await page.locator('.tile-button').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
    const revealedOrder = (await page.getByTestId('stage-progress').textContent()) ?? ''
    replayTwo.push(`${revealedOrder}|${labels.slice(0, 4).join(',')}`)
  }
  expect(replayTwo).toEqual(firstTwo)

  // Finish the grid: exactly 16 reveals, each tile removed once.
  for (let i = 2; i < 16; i += 1) await page.getByTestId('reveal-next').click()
  await expect(page.getByTestId('stage-progress')).toContainText('16 of 16 revealed')
  await expect(page.getByTestId('stage-complete')).toBeVisible()
  await expect(page.getByTestId('reveal-next')).toBeDisabled()
})

test('timed mode waits for Start, pauses and resumes, and stops at completion', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('open-samples').click()
  await page.getByRole('radio', { name: 'Timed' }).check()
  await page.getByLabel('Seconds between reveals').fill('3')
  await page.getByTestId('present-button').click()

  await expect(page.getByTestId('timer-start')).toBeVisible()
  await expect(page.getByTestId('timer-status')).toContainText('Timer ready')
  await page.waitForTimeout(3600)
  await expect(page.getByTestId('stage-progress')).toContainText('0 of 16 revealed')

  await page.getByTestId('timer-start').click()
  await expect(page.getByTestId('timer-status')).toContainText('Timer running')
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed', { timeout: 6000 })
  await page.getByTestId('timer-pause').click()
  await expect(page.getByTestId('timer-status')).toContainText('Timer paused')
  await page.waitForTimeout(3500)
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
  await page.getByTestId('timer-resume').click()
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 16 revealed', { timeout: 6000 })
  await page.getByTestId('timer-stop').click()
  await expect(page.getByTestId('timer-start')).toBeVisible()

  // Reveal the rest, then confirm Undo does not silently restart the timer.
  await page.getByTestId('reveal-all').click()
  await expect(page.getByTestId('stage-complete')).toBeVisible()
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('timer-start')).toBeVisible()
  await page.waitForTimeout(3400)
  await expect(page.getByTestId('stage-progress')).toContainText('15 of 16 revealed')
})

test('upload valid portrait and landscape PNGs, reject invalid files, and change the grid with confirmation', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await page.getByTestId('file-input').setInputFiles([
    { name: 'portrait-picture.png', mimeType: 'image/png', buffer: makePng(420, 640) },
    { name: 'landscape-picture.png', mimeType: 'image/png', buffer: makePng(900, 480, [21, 36, 58]) },
  ])
  await expect(page.getByTestId('deck-count')).toContainText('2 of 12')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')

  // Large upload was resized to 1920px on its longest side.
  await page.getByTestId('deck-item-1').getByRole('button').first().click()
  await expect(page.getByText('1920 × 1024 pixels')).toBeVisible()

  // Invalid uploads: SVG disguised as image, corrupt PNG, oversized file.
  await page.getByTestId('file-input').setInputFiles([
    { name: 'vector.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') },
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a png') },
  ])
  const notice = page.getByTestId('notice')
  await expect(notice).toContainText('vector.svg')
  await expect(notice).toContainText('broken.png')
  await expect(page.getByTestId('deck-count')).toContainText('2 of 12')

  const big = Buffer.alloc(10 * 1024 * 1024 + 1, 1)
  big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  await page.getByTestId('file-input').setInputFiles([{ name: 'too-big.png', mimeType: 'image/png', buffer: big }])
  await expect(page.getByTestId('notice')).toContainText('larger than 10 MB')
  await expect(page.getByTestId('deck-count')).toContainText('2 of 12')

  // Grid change resets progress after confirmation.
  await page.getByTestId('present-button').click()
  await page.getByTestId('tile-0').click()
  await page.getByTestId('tile-1').click()
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 9 revealed')
  await page.getByRole('button', { name: 'Exit stage' }).click()
  await page.getByRole('radio', { name: '5 by 5 grid' }).check()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('clears its reveal progress (2 revealed)')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('radio', { name: '3 by 3 grid' })).toBeChecked()
  await page.getByRole('radio', { name: '5 by 5 grid' }).check()
  await page.getByRole('button', { name: 'Change grid and clear' }).click()
  await page.getByTestId('present-button').click()
  await expect(page.getByTestId('stage-progress')).toContainText('0 of 25 revealed')

  // Progress is kept per activity within the presentation session.
  await page.getByTestId('tile-0').click()
  await page.getByRole('button', { name: 'Exit stage' }).click()
  await page.getByTestId('present-button').click()
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 25 revealed')
  await page.getByRole('button', { name: 'Exit stage' }).click()
})

test('deck persists after reload, can be reordered, renamed and deleted, and clear-all works', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('open-samples').click()
  await expect(page.getByTestId('deck-count')).toContainText('3 of 12')

  await page.getByLabel('Title').fill('My custom title')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')
  await page.getByRole('button', { name: 'Move What is hiding? later' }).click()
  await page.waitForTimeout(300)

  await page.reload()
  await expect(page.getByTestId('deck-count')).toContainText('3 of 12')
  await expect(page.getByTestId('deck-item-0')).toContainText('A healthy snack')
  await expect(page.getByTestId('deck-item-1')).toContainText('My custom title')

  await page.getByRole('button', { name: 'Duplicate A healthy snack' }).click()
  await expect(page.getByTestId('deck-count')).toContainText('4 of 12')
  await page.getByRole('button', { name: 'Delete A healthy snack (copy)' }).click()
  await page.getByRole('button', { name: 'Delete picture' }).click()
  await expect(page.getByTestId('deck-count')).toContainText('3 of 12')

  await page.getByTestId('deck-item-0').getByRole('button').first().click()
  await page.getByRole('button', { name: 'Delete A healthy snack' }).click()
  await page.getByRole('button', { name: 'Delete picture' }).click()
  await expect(page.getByTestId('deck-count')).toContainText('2 of 12')

  await page.getByRole('button', { name: 'Clear all data' }).click()
  await page.getByRole('button', { name: 'Clear everything' }).click()
  await expect(page.getByRole('heading', { name: 'Start with a picture' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Start with a picture' })).toBeVisible()
})

test('export, import round-trip, malformed backup rejection and language switching', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('open-samples').click()
  await page.getByTestId('file-input').setInputFiles([{ name: 'teacher-picture.png', mimeType: 'image/png', buffer: makePng(240, 180) }])
  await expect(page.getByTestId('deck-count')).toContainText('4 of 12')

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export-button').click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const exported = JSON.parse((await import('node:fs')).readFileSync(path as string, 'utf8')) as { format: string; version: number; activities: unknown[] }
  expect(exported.format).toBe('uncover-deck')
  expect(exported.version).toBe(1)
  expect(exported.activities).toHaveLength(4)
  expect(download.suggestedFilename()).toMatch(/^uncover-backup-\d{4}-\d{2}-\d{2}\.json$/)

  // Adding the same backup would overflow the 12-picture deck, so replace instead.
  await page.getByTestId('import-input').setInputFiles({ name: 'my-backup.json', mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(path as string) })
  await expect(page.getByRole('dialog')).toContainText('contains 4 pictures')
  await page.getByRole('button', { name: 'Replace current deck' }).click()
  await expect(page.getByTestId('deck-count')).toContainText('4 of 12')
  await expect(page.getByTestId('notice')).toContainText('Replaced the deck with 4 pictures')

  // Malformed and wrong-version backups are rejected atomically.
  const before = await page.getByTestId('deck-count').textContent()
  await page.getByTestId('import-input').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"uncover-deck","version":1,"activities":[{"title":"x"}]}') })
  await expect(page.getByTestId('notice')).toContainText('Nothing was imported')
  await page.getByTestId('import-input').setInputFiles({ name: 'future.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"uncover-deck","version":9,"activities":[]}') })
  await expect(page.getByTestId('notice')).toContainText('unsupported version')
  await page.getByTestId('import-input').setInputFiles({ name: 'text.json', mimeType: 'application/json', buffer: Buffer.from('not json at all') })
  await expect(page.getByTestId('notice')).toContainText('not an Uncover backup')
  await expect(page.getByTestId('deck-count')).toHaveText(before ?? '')

  // Language switch localises the interface and built-in samples, and persists.
  await page.getByTestId('language-toggle').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.getByTestId('present-button')).toContainText('开始演示')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.getByTestId('deck-item-0')).toContainText('藏着什么？')
  await page.getByTestId('present-button').click()
  await expect(page.getByRole('button', { name: /揭开第 \d+ 行第 \d+ 列的格子/ }).first()).toBeVisible()
  await page.keyboard.press('h')
  await page.keyboard.press('a')
  await expect(page.getByTestId('answer-text')).toBeVisible()
})

test('Chinese stage, answer and editor states render correctly on a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByTestId('language-toggle').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.getByRole('heading', { name: '从一张图片开始' })).toBeVisible()
  await expect(page.getByTestId('install-panel')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false)
  await page.getByTestId('play-sample').click()
  await expect(page.getByTestId('stage')).toBeVisible()
  await page.getByTestId('tile-0').click()
  await page.getByTestId('hint-toggle').click()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  expect(overflow).toBe(false)
  await page.getByTestId('answer-toggle').click()
  await expect(page.getByTestId('answer-text')).toHaveText('一辆红色的自行车')
  // All stage controls remain reachable within the viewport.
  for (const id of ['reveal-next', 'undo', 'reset', 'reshuffle']) {
    await expect(page.getByTestId(id)).toBeVisible()
  }
})

test('service worker is scoped to /Uncover/ and the app reloads offline', async ({ page, context }) => {
  await page.goto('./')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')
  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return { scope: registration.scope, script: registration.active?.scriptURL ?? '' }
  })
  expect(scope.scope).toBe('http://127.0.0.1:4300/Uncover/')
  expect(scope.script).toBe('http://127.0.0.1:4300/Uncover/sw.js')
  // Wait until the shell and the sample artwork are in the Uncover cache.
  await expect.poll(async () =>
    page.evaluate(async () => {
      const keys = await caches.keys()
      const name = keys.find((key) => key.startsWith('uncover-shell-'))
      if (!name) return 0
      const cache = await caches.open(name)
      return (await cache.keys()).length
    }),
  ).toBeGreaterThanOrEqual(10)

  const manifest = await (await page.request.get('./manifest.webmanifest')).json() as { start_url: string; scope: string }
  expect(manifest.scope).toBe('./')
  expect(manifest.start_url).toBe('./')

  await page.getByTestId('play-sample').click()
  await expect(page.getByTestId('stage')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('stage')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Picture for the guessing activity' })).toBeVisible()
  await page.getByTestId('reveal-next').click()
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 16 revealed')
  await context.setOffline(false)
})

test('fullscreen falls back gracefully when the browser refuses it', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('denied for test'))
  })
  await startSample(page)
  await page.getByRole('button', { name: 'Fullscreen' }).click()
  await expect(page.getByTestId('stage-toast')).toContainText('Fullscreen could not start')
  await expect(page.getByTestId('stage')).toBeVisible()
})
