const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { Readable, Transform, pipeline: streamPipeline } = require('stream')
const { pipeline: pipelinePromise } = require('stream/promises')
const {
  encryptStream,
  decryptStream,
  encryptToBuffer,
  decryptBuffer,
  verifyPassword,
  createPasswordHash
} = require('./crypto')
const NotesStore = require('./store')

let mainWindow
let store

const isDev = !app.isPackaged

const MEMORY_WARN_THRESHOLD = 512 * 1024 * 1024
const MEMORY_LOG_INTERVAL = 30000
let memoryMonitorTimer = null

function logMemoryUsage(label) {
  const usage = process.memoryUsage()
  const format = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (isDev) {
    console.log(
      `[Memory ${label}] rss=${format(usage.rss)} heapTotal=${format(
        usage.heapTotal
      )} heapUsed=${format(usage.heapUsed)} external=${format(usage.external)}`
    )
  }
  return usage
}

function startMemoryMonitor() {
  if (memoryMonitorTimer) clearInterval(memoryMonitorTimer)
  memoryMonitorTimer = setInterval(() => {
    const usage = logMemoryUsage('monitor')
    if (usage.heapUsed > MEMORY_WARN_THRESHOLD) {
      console.warn(
        `[Memory] High memory usage detected: ${(
          usage.heapUsed /
          1024 /
          1024
        ).toFixed(1)} MB`
      )
      if (global.gc) {
        global.gc()
        logMemoryUsage('after-gc')
      }
    }
  }, MEMORY_LOG_INTERVAL)
}

function stopMemoryMonitor() {
  if (memoryMonitorTimer) {
    clearInterval(memoryMonitorTimer)
    memoryMonitorTimer = null
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.webContents.on('did-finish-load', () => {
    logMemoryUsage('window-loaded')
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  store = new NotesStore(app.getPath('userData'))
  createWindow()
  startMemoryMonitor()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  stopMemoryMonitor()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

ipcMain.handle('app:has-password', () => {
  return store.hasPassword()
})

ipcMain.handle('app:set-password', (_event, password) => {
  const passwordHash = createPasswordHash(password)
  store.setPasswordHash(passwordHash)
  return { success: true }
})

ipcMain.handle('app:auth', (_event, password) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (valid) {
    return { success: true }
  }
  return { success: false, error: '密码错误' }
})

ipcMain.handle('notes:list', (_event, password) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  const notes = store.listNotes()
  return { success: true, notes }
})

ipcMain.handle('notes:read', async (_event, { id, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  try {
    logMemoryUsage('read-start')

    const readStream = store.createReadStream(id)
    const decryptTransform = decryptStream(readStream, password)

    const chunks = []
    const collectTransform = new Transform({
      transform(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk))
        callback(null)
      }
    })

    await pipelinePromise(decryptTransform, collectTransform)

    const content = Buffer.concat(chunks).toString('utf8')

    for (let i = 0; i < chunks.length; i++) {
      chunks[i] = null
    }
    chunks.length = 0

    logMemoryUsage('read-end')

    if (global.gc) {
      global.gc()
      logMemoryUsage('read-after-gc')
    }

    return { success: true, content }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('notes:save', async (_event, { id, content, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  try {
    logMemoryUsage('save-start')

    const noteId = id || store.generateId()

    let backupVersion = null
    if (id && store.noteExists(id)) {
      backupVersion = store.backupNote(id)
      store.cleanupOldHistory(id)
    }

    const contentBuffer = Buffer.from(content, 'utf8')
    const inputStream = Readable.from(contentBuffer)

    const { stream: encryptedStream } = encryptStream(inputStream, password)
    await store.writeNoteStream(noteId, encryptedStream)

    inputStream.destroy()

    logMemoryUsage('save-end')

    if (global.gc) {
      global.gc()
      logMemoryUsage('save-after-gc')
    }

    return { success: true, id: noteId, backup: backupVersion }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('notes:history', (_event, { noteId, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  const versions = store.listHistory(noteId)
  return { success: true, versions }
})

ipcMain.handle('notes:history:read', async (_event, { noteId, version, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  try {
    logMemoryUsage('history-read-start')

    const readStream = store.createHistoryReadStream(noteId, version)
    const decryptTransform = decryptStream(readStream, password)

    const chunks = []
    const collectTransform = new Transform({
      transform(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk))
        callback(null)
      }
    })

    await pipelinePromise(decryptTransform, collectTransform)

    const content = Buffer.concat(chunks).toString('utf8')

    for (let i = 0; i < chunks.length; i++) {
      chunks[i] = null
    }
    chunks.length = 0

    logMemoryUsage('history-read-end')

    if (global.gc) {
      global.gc()
      logMemoryUsage('history-read-after-gc')
    }

    return { success: true, content }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('notes:history:restore', async (_event, { noteId, version, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  try {
    store.restoreHistoryVersion(noteId, version)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('notes:delete', (_event, { id, password }) => {
  const storedHash = store.getPasswordHash()
  if (!storedHash) {
    return { success: false, error: '未设置主密码' }
  }
  const valid = verifyPassword(password, storedHash)
  if (!valid) {
    return { success: false, error: '密码错误' }
  }

  const result = store.deleteNote(id)
  return { success: result }
})
