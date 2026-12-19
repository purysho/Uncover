// Uncover desktop shell. Reuses the static web build from dist/ inside a
// sandboxed renderer served from a private, standard uncover://app/ origin.
// No preload, no IPC, no remote content and no automatic updates.
const { app, BrowserWindow, Menu, protocol, net, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const APP_SCHEME = 'uncover'
const APP_HOST = 'app'
const DIST_DIR = path.join(__dirname, '..', 'dist')
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png')
const START_URL = `${APP_SCHEME}://${APP_HOST}/index.html`
const IS_SMOKE_TEST = process.argv.includes('--smoke')
const PARTITION = 'persist:uncover'
const TRUSTED_EXTERNAL_HOSTS = new Set(['github.com', 'purysho.github.io'])

app.setName('Uncover')

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])

/** @type {BrowserWindow | null} */
let mainWindow = null
let smokeFinished = false

function notFound() {
  return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
}

function handleProtocolRequest(request) {
  let relative
  try {
    const url = new URL(request.url)
    if (url.host !== APP_HOST) return Promise.resolve(notFound())
    relative = decodeURIComponent(url.pathname).replace(/^\/+/, '')
  } catch {
    return Promise.resolve(notFound())
  }
  if (!relative) relative = 'index.html'
  const target = path.resolve(DIST_DIR, relative)
  if (target !== DIST_DIR && !target.startsWith(DIST_DIR + path.sep)) return Promise.resolve(notFound())
  return net.fetch(pathToFileURL(target).toString()).catch(() => notFound())
}

function isTrustedExternal(rawUrl) {
  try {
    const url = new URL(rawUrl)
    return url.protocol === 'https:' && TRUSTED_EXTERNAL_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}

function openTrustedExternal(rawUrl) {
  if (isTrustedExternal(rawUrl)) void shell.openExternal(rawUrl)
}

function finishSmoke(passed, payload) {
  if (smokeFinished) return
  smokeFinished = true
  console.log(`UNCOVER_DESKTOP_SMOKE ${JSON.stringify(payload)}`)
  if (!passed) process.exitCode = 1
  app.quit()
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 880,
    minHeight: 600,
    show: false,
    title: 'Uncover',
    backgroundColor: '#F8F5EC',
    autoHideMenuBar: true,
    icon: ICON_PATH,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      partition: PARTITION,
      // No preload: the renderer has no bridge to Node.
    },
  })

  mainWindow.once('ready-to-show', () => {
    if (!IS_SMOKE_TEST) mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openTrustedExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${APP_SCHEME}://${APP_HOST}/`)) return
    event.preventDefault()
    openTrustedExternal(url)
  })

  mainWindow.webContents.on('will-attach-webview', (event) => event.preventDefault())
  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  mainWindow.webContents.session.setPermissionCheckHandler(() => false)

  if (IS_SMOKE_TEST) {
    const timer = setTimeout(
      () => finishSmoke(false, { rendered: false, reason: 'timeout', url: START_URL }),
      IS_SMOKE_TEST ? 20000 : 0,
    )
    mainWindow.webContents.once('did-finish-load', () => {
      mainWindow?.webContents
        .executeJavaScript(
          `new Promise((resolve) => {
            const started = Date.now();
            const check = () => {
              const root = document.querySelector('#root .app-shell, #root .boot-screen, #root [data-testid="stage"]');
              if (root || Date.now() - started > 8000) {
                resolve(JSON.stringify({
                  title: document.title,
                  protocol: location.protocol,
                  rendered: !!root,
                  hasUncover: document.body.innerText.includes('Uncover'),
                  text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 140)
                }));
              } else { setTimeout(check, 100); }
            };
            check();
          })`,
        )
        .then((result) => {
          clearTimeout(timer)
          const payload = JSON.parse(result)
          finishSmoke(Boolean(payload.rendered), payload)
        })
        .catch((error) => {
          clearTimeout(timer)
          finishSmoke(false, { rendered: false, reason: String(error) })
        })
    })
    mainWindow.webContents.once('did-fail-load', (_event, code, description) => {
      clearTimeout(timer)
      finishSmoke(false, { rendered: false, reason: `did-fail-load ${code} ${description}` })
    })
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  void mainWindow.loadURL(START_URL)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    protocol.handle(APP_SCHEME, handleProtocolRequest)
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
