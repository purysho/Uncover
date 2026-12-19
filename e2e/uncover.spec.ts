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

/**
 * Picks a styled radio option the way a person does: by clicking its visible
 * label. The real input is a visually hidden 1×1 element underneath the label,
 * so clicking the input directly is intercepted and never completes.
 */
const optionLabel = (page: Page, label: string) => {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return page
    .locator('label.choice')
    .filter({ has: page.locator('.choice-label', { hasText: new RegExp(`^${escaped}$`) }) })
}

/** Picks an option that applies straight away, then confirms it is selected. */
const chooseOption = async (page: Page, label: string) => {
  const option = optionLabel(page, label)
  await option.click()
  await expect(option.locator('input[type="radio"]')).toBeChecked()
}

/**
 * Picks a grid that would clear reveal progress. This opens a confirmation
 * dialog and the radio only becomes checked once the change is confirmed.
 */
const requestGridChange = async (page: Page, label: string) => {
  await optionLabel(page, label).click()
}

/** Reads the titles in the deck snapshot saved to IndexedDB (in deck order). */
const readSavedDeck = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('uncover-deck-v1')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const snapshot = await new Promise<{ activities?: { title: string }[] } | undefined>((resolve, reject) => {
        const request = db.transaction('meta', 'readonly').objectStore('meta').get('snapshot')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return (snapshot?.activities ?? []).map((activity) => activity.title)
    } finally {
      db.close()
    }
  })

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
  // Real screenshots of the app are shown on the main page, below the installers.
  const gallery = page.getByTestId('screenshots')
  await expect(gallery).toBeVisible()
  const shots = gallery.locator('img')
  await expect(shots).toHaveCount(3)
  await gallery.scrollIntoViewIfNeeded()
  for (const shot of await shots.all()) {
    await expect.poll(() => shot.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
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
  await chooseOption(page, 'Random')
  const seed = ((await page.getByTestId('seed-value').textContent()) ?? '').trim()
  expect(seed).toMatch(/^\d+$/)
  await page.getByTestId('present-button').click()

  // Reveals one tile with "Reveal next" and returns which tile was uncovered.
  const coveredTiles = () =>
    page.locator('.tile-button').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-tile') ?? ''))
  const revealOne = async (expectedRevealed: number): Promise<string> => {
    const before = await coveredTiles()
    await page.getByTestId('reveal-next').click()
    await expect(page.getByTestId('stage-progress')).toContainText(`${expectedRevealed} of 16 revealed`)
    const after = await coveredTiles()
    expect(after).toHaveLength(16 - expectedRevealed)
    const newlyRevealed = before.filter((tile) => !after.includes(tile))
    expect(newlyRevealed).toHaveLength(1)
    return newlyRevealed[0] ?? ''
  }

  const firstRun = [await revealOne(1), await revealOne(2)]
  expect(new Set(firstRun).size).toBe(2)

  // Progress is kept when leaving the stage, so reset to replay from the start.
  // Reset keeps the seed, so the same two tiles must come up in the same order.
  await page.getByTestId('reset').click()
  await expect(page.getByRole('dialog')).toContainText('The same seed is kept')
  await page.getByRole('button', { name: 'Reset activity' }).click()
  await expect(page.getByTestId('stage-progress')).toContainText('0 of 16 revealed')

  const replay = [await revealOne(1), await revealOne(2)]
  expect(replay).toEqual(firstRun)

  // Finish the grid: all 16 tiles are revealed exactly once and the stage completes.
  const revealedOrder = new Set<string>(replay)
  for (let revealed = 3; revealed <= 16; revealed += 1) revealedOrder.add(await revealOne(revealed))
  expect(revealedOrder.size).toBe(16)
  await expect(page.locator('.tile-button')).toHaveCount(0)
  await expect(page.getByTestId('stage-complete')).toBeVisible()
  await expect(page.getByTestId('reveal-next')).toBeDisabled()
})

test('timed mode waits for Start, pauses, resumes and stops without a surprise restart', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('open-samples').click()
  await chooseOption(page, 'Timed')
  await page.getByLabel('Seconds between reveals').fill('3')
  await page.getByTestId('present-button').click()

  // In timed mode tiles open only from the timer, so there is no manual "Reveal all".
  await expect(page.getByTestId('reveal-all')).toHaveCount(0)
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
  await expect(page.getByTestId('timer-status')).toContainText('Timer ready')
  await page.waitForTimeout(3400)
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 16 revealed')

  // Undo after stopping leaves the timer stopped: it must not silently restart.
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
  await expect(page.getByTestId('timer-start')).toBeVisible()
  await page.waitForTimeout(3400)
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
})

test('upload valid portrait and landscape PNGs, reject invalid files, and change the grid with confirmation', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await page.getByTestId('file-input').setInputFiles([
    { name: 'portrait-picture.png', mimeType: 'image/png', buffer: makePng(420, 640) },
    { name: 'landscape-picture.png', mimeType: 'image/png', buffer: makePng(2400, 1280, [21, 36, 58]) },
  ])
  await expect(page.getByTestId('deck-count')).toContainText('2 of 12')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')

  // Small pictures keep their size (they are never upscaled); a large picture
  // is shrunk to 1920 px on its longest side, keeping its aspect ratio.
  await page.getByTestId('deck-item-0').getByRole('button').first().click()
  await expect(page.getByText('420 × 640 pixels')).toBeVisible()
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

  // A newly added picture starts on the default 4 by 4 grid. Changing grid
  // resets progress only after confirmation.
  await page.getByTestId('present-button').click()
  await expect(page.getByTestId('stage-progress')).toContainText('0 of 16 revealed')
  await page.getByTestId('tile-0').click()
  await page.getByTestId('tile-1').click()
  await expect(page.getByTestId('stage-progress')).toContainText('2 of 16 revealed')
  await page.getByRole('button', { name: 'Exit stage' }).click()
  await requestGridChange(page, '5 by 5 grid')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('clears its reveal progress (2 revealed)')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('radio', { name: '4 by 4 grid' })).toBeChecked()
  await requestGridChange(page, '5 by 5 grid')
  await expect(page.getByRole('dialog')).toContainText('clears its reveal progress (2 revealed)')
  await page.getByRole('button', { name: 'Change grid and clear' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('radio', { name: '5 by 5 grid' })).toBeChecked()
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

  // With a deck open, the one-click installers stay on the main page too.
  await expect(page.getByTestId('install-panel')).toBeVisible()
  await expect(page.getByTestId('install-windows')).toHaveAttribute('href', /Uncover-Windows-x64\.exe$/)
  await expect(page.getByTestId('install-mac')).toHaveAttribute('href', /Uncover-macOS-(arm64|x64)\.dmg$/)
  await expect(page.getByTestId('install-linux')).toHaveAttribute('href', /Uncover-Linux-x64\.AppImage$/)

  // The first sample is selected; renaming it also renames its deck buttons.
  await page.getByLabel('Title').fill('My custom title')
  await page.getByRole('button', { name: 'Move My custom title later' }).click()
  await expect.poll(() => readSavedDeck(page)).toEqual(['A healthy snack', 'My custom title', 'Emergency!'])

  await page.reload()
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')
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
  // Wait until the sample deck has been written to IndexedDB.
  await expect.poll(() => readSavedDeck(page)).toHaveLength(3)

  await context.setOffline(true)
  await page.reload()
  // Offline, the service worker serves the cached shell and the app reopens in
  // the editor with the saved deck read back from IndexedDB.
  await expect(page.getByTestId('editor')).toBeVisible()
  await expect(page.getByTestId('stage')).toHaveCount(0)
  await expect(page.getByTestId('deck-count')).toContainText('3 of 12')
  await expect(page.getByTestId('deck-item-0')).toContainText('What is hiding?')
  await expect(page.getByTestId('save-status')).toContainText('Saved on this device')

  // Presenting still works with no network: the sample picture comes from cache.
  await page.getByTestId('present-button').click()
  await expect(page.getByTestId('stage')).toBeVisible()
  const offlinePicture = page.getByRole('img', { name: 'Picture for the guessing activity' })
  await expect(offlinePicture).toBeVisible()
  await expect.poll(() => offlinePicture.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1200)
  await page.getByTestId('reveal-next').click()
  await expect(page.getByTestId('stage-progress')).toContainText('1 of 16 revealed')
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
