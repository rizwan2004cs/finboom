const { app, BrowserWindow, Menu, dialog, nativeTheme, session, shell } = require("electron")
const fs = require("node:fs")
const path = require("node:path")
const { classify } = require("./links")
const { startSignIn } = require("./signin")

// Installed copies always use the real site; the override is for development only.
const BASE = (!app.isPackaged && process.env.FINBOOM_URL) || "https://finboom.mohammad-rizwan.com"
const START = `${BASE}/dashboard`
const RELEASES = "https://github.com/rizwan2004cs/finboom/releases/latest"
const SMOKE = process.argv.includes("--smoke-test")
const ABORTED = -3 // a navigation we replaced with another one

let win = null
let attempt = null

app.userAgentFallback = `${app.userAgentFallback} FinBoomDesktop/${app.getVersion()}`

const stateFile = () => path.join(app.getPath("userData"), "window.json")
function savedSize() {
  try {
    const { width, height } = JSON.parse(fs.readFileSync(stateFile(), "utf8"))
    if (width >= 400 && height >= 500) return { width, height }
  } catch {}
  return { width: 1280, height: 820 }
}

const openOutside = (url) => shell.openExternal(url).catch(() => {})

async function signIn() {
  attempt?.cancel()
  const mine = (attempt = startSignIn({ base: BASE, openExternal: openOutside }))
  try {
    const ticket = await mine.ticket
    win?.loadURL(`${BASE}/desktop-auth/complete#ticket=${encodeURIComponent(ticket)}`)
    if (win?.isMinimized()) win.restore()
    win?.show()
    app.focus({ steal: true })
  } catch {
    // Cancelled or timed out: the sign-in button is still there to try again.
  } finally {
    if (attempt === mine) attempt = null
  }
}

function follow(event, url) {
  const kind = classify(url, BASE)
  if (kind === "app") return
  event.preventDefault()
  if (kind === "signin") signIn()
  else if (kind === "home") win?.loadURL(START)
  else if (kind === "browser") openOutside(url)
}

function createWindow() {
  win = new BrowserWindow({
    ...savedSize(),
    minWidth: 400,
    minHeight: 500,
    title: "FinBoom",
    show: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0C0E11" : "#FBFCFD",
    icon: process.platform === "linux" ? path.join(__dirname, "icon.png") : undefined,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  })
  win.once("ready-to-show", () => win?.show())
  win.on("close", () => {
    try {
      const { width, height } = win.getNormalBounds()
      fs.writeFileSync(stateFile(), JSON.stringify({ width, height }))
    } catch {}
  })
  win.on("closed", () => { win = null; attempt?.cancel() })

  const page = win.webContents
  page.on("will-navigate", (event) => follow(event, event.url))
  page.on("will-redirect", (event) => { if (event.isMainFrame) follow(event, event.url) })
  page.setWindowOpenHandler(({ url }) => {
    const kind = classify(url, BASE)
    if (kind === "app") win?.loadURL(url)
    else if (kind === "signin") signIn()
    else if (kind === "browser") openOutside(url)
    return { action: "deny" }
  })
  page.on("did-fail-load", (_event, code, _text, url, isMainFrame) => {
    if (!isMainFrame || code === ABORTED) return
    if (SMOKE) return finishSmoke(1, `load failed: ${code}`)
    win?.loadFile(path.join(__dirname, "offline.html"), { query: { to: classify(url, BASE) === "app" ? url : START } })
  })
  win.loadURL(SMOKE ? `${BASE}/login` : START)
}

function buildMenu() {
  const mac = process.platform === "darwin"
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: "appMenu" }] : [{ label: "File", submenu: [{ role: "quit" }] }]),
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { label: "Dashboard", accelerator: "CmdOrCtrl+Shift+H", click: () => win?.loadURL(START) },
        { label: "Back", accelerator: mac ? "Cmd+[" : "Alt+Left", click: () => win?.webContents.navigationHistory.goBack() },
        { label: "Forward", accelerator: mac ? "Cmd+]" : "Alt+Right", click: () => win?.webContents.navigationHistory.goForward() },
        { role: "reload" },
        { type: "separator" },
        { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: `Version ${app.getVersion()}`, enabled: false },
        { label: "Get the newest version", click: () => openOutside(RELEASES) },
      ],
    },
  ]))
}

// `--smoke-test` opens the sign-in page, saves a picture, and reports whether it worked. CI runs it on
// every system with the packaged app.
function finishSmoke(code, message) {
  console.log(`smoke: ${message}`)
  app.exit(code)
}
async function smoke() {
  setTimeout(() => finishSmoke(1, "timed out"), 60_000)
  const page = win.webContents
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000))
    const text = await page.executeJavaScript("document.body?.innerText ?? ''").catch(() => "")
    if (/Sign in with your browser/.test(text)) break
  }
  const image = await page.capturePage()
  fs.writeFileSync(path.join(process.env.SMOKE_DIR || app.getPath("temp"), "finboom-smoke.png"), image.toPNG())
  finishSmoke(0, `ok ${process.platform} ${process.arch}`)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  app.whenReady().then(() => {
    // The site may notify and copy. Nothing else (camera, microphone, location) is needed.
    const allowed = new Set(["notifications", "clipboard-sanitized-write"])
    const fromSite = (url) => { try { return new URL(url).origin === new URL(BASE).origin } catch { return false } }
    session.defaultSession.setPermissionRequestHandler((page, permission, done) => done(allowed.has(permission) && fromSite(page.getURL())))
    session.defaultSession.setPermissionCheckHandler((_page, permission, origin) => allowed.has(permission) && fromSite(origin))
    buildMenu()
    createWindow()
    if (SMOKE) smoke()
    app.on("activate", () => { if (!win) createWindow() })
  }).catch((err) => {
    dialog.showErrorBox("FinBoom couldn't start", String(err?.message ?? err))
    app.exit(1)
  })
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit() })
}
