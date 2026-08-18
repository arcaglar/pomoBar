const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, Notification, screen, nativeTheme } = require('electron')
const { createTimer, formatTime } = require('./timer.cjs')

const POPUP_WIDTH = 300
const POPUP_HEIGHT = 222
const DEV_SERVER_URL = 'http://127.0.0.1:5173'

const timer = createTimer()
let popup = null
let tray = null
let isQuitting = false
let lastHideAt = 0
let finishHandled = false
const activeNotifications = new Set()

function createTrayImage() {
  // 1x1 transparent PNG, embedded so no asset path is needed at runtime.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
    'base64',
  )
  const image = nativeImage.createFromBuffer(png)
  if (image.isEmpty()) {
    return nativeImage.createEmpty()
  }
  image.setTemplateImage(true)
  return image
}

function updateTrayTitle(state) {
  if (!tray) {
    return
  }

  const title = `🍅 ${formatTime(state.remainingSeconds)}`
  tray.setTitle(title, { fontType: 'monospacedDigit' })
  tray.setToolTip(title)
}

function broadcastState(state) {
  updateTrayTitle(state)
  if (popup && !popup.isDestroyed()) {
    popup.webContents.send('timer:state-changed', state)
  }
}

function applescriptString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function getCompletionSoundPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'assets', 'complete.wav')
  }
  return path.join(__dirname, 'assets', 'complete.wav')
}

function playCompletionSound() {
  const soundPath = getCompletionSoundPath()
  console.log('[pomodoro] completion sound path', soundPath)

  if (!fs.existsSync(soundPath)) {
    console.error('[pomodoro] completion sound missing', soundPath)
    return
  }

  if (process.platform !== 'darwin') {
    console.log('[pomodoro] completion sound skipped (not macOS)')
    return
  }

  const player = spawn('afplay', [soundPath], {
    stdio: 'ignore',
    detached: true,
  })
  player.unref()
  player.on('error', (error) => {
    console.error('[pomodoro] completion sound failed', error)
  })
}

function showOsascriptNotification(title, body) {
  if (process.platform !== 'darwin') {
    return
  }

  const script = `display notification ${applescriptString(body)} with title ${applescriptString(title)}`
  const notifier = spawn('osascript', ['-e', script], {
    stdio: 'ignore',
    detached: true,
  })
  notifier.unref()
  notifier.on('error', (error) => {
    console.error('[pomodoro] osascript notification failed', error)
  })
}

function showCompletionNotification(durationMinutes) {
  const title = 'Pomodoro tamamlandı 🍅'
  const body = `${durationMinutes} dakikalık odak süren bitti.`
  const supported = Notification.isSupported()
  console.log('[pomodoro] Notification.isSupported()', supported)

  let fallbackUsed = false
  function fallback() {
    if (fallbackUsed) {
      return
    }
    fallbackUsed = true
    showOsascriptNotification(title, body)
  }

  if (!supported) {
    fallback()
    return
  }

  const notification = new Notification({
    title,
    body,
    silent: false,
  })

  activeNotifications.add(notification)

  notification.on('show', () => {
    console.log('[pomodoro] notification show')
  })

  notification.on('failed', (...args) => {
    console.error('[pomodoro] notification failed', ...args)
    fallback()
    activeNotifications.delete(notification)
  })

  notification.on('close', () => {
    activeNotifications.delete(notification)
  })

  notification.on('click', () => {
    activeNotifications.delete(notification)
    if (tray) {
      showPopup(tray.getBounds())
    }
  })

  notification.show()
}

function handleTimerFinished(durationMinutes) {
  if (finishHandled) {
    console.log('[pomodoro] timer:finished ignored (already handled)')
    return
  }

  finishHandled = true
  console.log('[pomodoro] timer:finished', { durationMinutes })

  if (popup && !popup.isDestroyed()) {
    popup.webContents.send('timer:finished', { durationMinutes })
  }

  playCompletionSound()
  showCompletionNotification(durationMinutes)
}

function getPopupPosition(trayBounds) {
  const bounds = trayBounds && trayBounds.width ? trayBounds : tray.getBounds()
  const display = screen.getDisplayNearestPoint({
    x: Math.round(bounds.x),
    y: Math.round(bounds.y),
  })
  const workArea = display.workArea

  let x = Math.round(bounds.x + bounds.width - POPUP_WIDTH)
  let y = Math.round(bounds.y + bounds.height + 6)

  x = Math.min(Math.max(workArea.x + 8, x), workArea.x + workArea.width - POPUP_WIDTH - 8)
  y = Math.min(y, workArea.y + workArea.height - POPUP_HEIGHT - 8)

  return { x, y }
}

function showPopup(trayBounds) {
  if (!popup || popup.isDestroyed()) {
    return
  }

  const { x, y } = getPopupPosition(trayBounds)
  popup.setPosition(x, y, false)
  popup.show()
  popup.focus()
}

function hidePopup() {
  if (!popup || popup.isDestroyed() || !popup.isVisible()) {
    return
  }
  lastHideAt = Date.now()
  popup.hide()
}

function togglePopup(trayBounds) {
  if (!popup || popup.isDestroyed()) {
    return
  }

  if (popup.isVisible()) {
    hidePopup()
    return
  }

  if (Date.now() - lastHideAt < 250) {
    return
  }

  showPopup(trayBounds)
}

function createPopupWindow() {
  popup = new BrowserWindow({
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    show: false,
    frame: false,
    resizable: false,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: true,
    hasShadow: true,
    roundedCorners: true,
    hiddenInMissionControl: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })

  popup.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  popup.setAlwaysOnTop(true, 'floating')
  if (typeof popup.setHiddenInMissionControl === 'function') {
    popup.setHiddenInMissionControl(true)
  }

  popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  popup.webContents.on('will-navigate', (event, url) => {
    const allowed = app.isPackaged ? url.startsWith('file:') : url.startsWith(DEV_SERVER_URL)
    if (!allowed) {
      event.preventDefault()
    }
  })

  popup.on('blur', () => {
    hidePopup()
  })

  popup.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      hidePopup()
    }
  })

  if (!app.isPackaged) {
    popup.loadURL(DEV_SERVER_URL)
  } else {
    popup.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

function createTray() {
  tray = new Tray(createTrayImage())
  tray.setIgnoreDoubleClickEvents(true)
  updateTrayTitle(timer.getState())

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Çıkış',
      click() {
        app.quit()
      },
    },
  ])

  tray.on('click', (_event, bounds) => {
    togglePopup(bounds)
  })

  tray.on('right-click', () => {
    tray.popUpContextMenu(contextMenu)
  })
}

function registerIpc() {
  ipcMain.handle('timer:get-state', () => timer.getState())
  ipcMain.handle('timer:set-duration', (_event, minutes) => timer.setDuration(minutes))
  ipcMain.handle('timer:start', () => timer.start())
  ipcMain.handle('timer:pause', () => timer.pause())
  ipcMain.handle('timer:reset', () => timer.reset())
}

timer.onChange((state) => {
  if (state.isRunning || state.remainingSeconds > 0) {
    finishHandled = false
  }
  broadcastState(state)
})

timer.onComplete((durationMinutes) => {
  handleTimerFinished(durationMinutes)
})

app.setName('Pomodoro')

const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (tray) {
      showPopup(tray.getBounds())
    }
  })

  app.on('before-quit', () => {
    isQuitting = true
    timer.destroy()
  })

  app.on('window-all-closed', (event) => {
    if (!isQuitting) {
      event.preventDefault()
    }
  })

  app.whenReady().then(() => {
    nativeTheme.themeSource = 'dark'
    if (process.platform === 'darwin') {
      app.dock.hide()
    }

    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: 'Pomodoro',
          submenu: [{ role: 'quit', label: 'Çıkış' }],
        },
      ]),
    )

    registerIpc()
    createPopupWindow()
    createTray()
    console.log('[pomodoro] Notification.isSupported()', Notification.isSupported())
  })
}
