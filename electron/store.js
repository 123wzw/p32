const fs = require('fs')
const path = require('path')
const { Readable } = require('stream')
const { pipeline: streamPipeline } = require('stream/promises')

const MAX_HISTORY_VERSIONS = 50

class NotesStore {
  constructor(appDataPath) {
    this.notesDir = path.join(appDataPath, 'notes')
    this.historyDir = path.join(appDataPath, 'notes', '.history')
    this.configDir = path.join(appDataPath, 'config')
    this.configFile = path.join(this.configDir, 'auth.json')
    this._ensureDirs()
  }

  _ensureDirs() {
    if (!fs.existsSync(this.notesDir)) {
      fs.mkdirSync(this.notesDir, { recursive: true })
    }
    if (!fs.existsSync(this.historyDir)) {
      fs.mkdirSync(this.historyDir, { recursive: true })
    }
    if (!fs.existsSync(this.configDir)) {
      fs.mkdirSync(this.configDir, { recursive: true })
    }
  }

  hasPassword() {
    return fs.existsSync(this.configFile)
  }

  getPasswordHash() {
    if (!this.hasPassword()) {
      return null
    }
    const data = JSON.parse(fs.readFileSync(this.configFile, 'utf8'))
    return data.passwordHash
  }

  setPasswordHash(passwordHash) {
    fs.writeFileSync(
      this.configFile,
      JSON.stringify({ passwordHash }, null, 2),
      'utf8'
    )
  }

  listNotes() {
    if (!fs.existsSync(this.notesDir)) {
      return []
    }
    const files = fs.readdirSync(this.notesDir)
    const notes = files
      .filter((f) => f.endsWith('.enc'))
      .map((f) => {
        const stat = fs.statSync(path.join(this.notesDir, f))
        return {
          id: f.replace('.enc', ''),
          filename: f,
          createdAt: stat.birthtime.toISOString(),
          updatedAt: stat.mtime.toISOString()
        }
      })
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    return notes
  }

  getNotePath(id) {
    return path.join(this.notesDir, `${id}.enc`)
  }

  getHistoryPath(noteId, timestamp) {
    return path.join(this.historyDir, `${noteId}_${timestamp}.enc`)
  }

  noteExists(id) {
    return fs.existsSync(this.getNotePath(id))
  }

  readNote(id) {
    const filepath = this.getNotePath(id)
    if (!fs.existsSync(filepath)) {
      throw new Error('笔记不存在')
    }
    return fs.readFileSync(filepath)
  }

  createReadStream(id) {
    const filepath = this.getNotePath(id)
    if (!fs.existsSync(filepath)) {
      throw new Error('笔记不存在')
    }
    return fs.createReadStream(filepath)
  }

  backupNote(id) {
    const filepath = this.getNotePath(id)
    if (!fs.existsSync(filepath)) {
      return null
    }
    const timestamp = Date.now()
    const backupPath = this.getHistoryPath(id, timestamp)

    fs.copyFileSync(filepath, backupPath)
    return {
      version: timestamp,
      timestamp: new Date(timestamp).toISOString()
    }
  }

  listHistory(noteId) {
    if (!fs.existsSync(this.historyDir)) {
      return []
    }
    const files = fs.readdirSync(this.historyDir)
    const versions = files
      .filter((f) => f.startsWith(`${noteId}_`) && f.endsWith('.enc'))
      .map((f) => {
        const timestamp = parseInt(
          f.replace(`${noteId}_`, '').replace('.enc', ''),
          10
        )
        const stat = fs.statSync(path.join(this.historyDir, f))
        return {
          version: timestamp,
          filename: f,
          size: stat.size,
          timestamp: new Date(timestamp).toISOString(),
          noteId: noteId
        }
      })
      .sort((a, b) => b.version - a.version)
    return versions
  }

  readHistoryVersion(noteId, version) {
    const filepath = this.getHistoryPath(noteId, version)
    if (!fs.existsSync(filepath)) {
      throw new Error('历史版本不存在')
    }
    return fs.readFileSync(filepath)
  }

  createHistoryReadStream(noteId, version) {
    const filepath = this.getHistoryPath(noteId, version)
    if (!fs.existsSync(filepath)) {
      throw new Error('历史版本不存在')
    }
    return fs.createReadStream(filepath)
  }

  restoreHistoryVersion(noteId, version) {
    const historyPath = this.getHistoryPath(noteId, version)
    const notePath = this.getNotePath(noteId)

    if (!fs.existsSync(historyPath)) {
      throw new Error('历史版本不存在')
    }

    this.backupNote(noteId)

    fs.copyFileSync(historyPath, notePath)
    return true
  }

  deleteHistoryVersion(noteId, version) {
    const filepath = this.getHistoryPath(noteId, version)
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath)
      return true
    }
    return false
  }

  cleanupOldHistory(noteId) {
    const versions = this.listHistory(noteId)
    if (versions.length <= MAX_HISTORY_VERSIONS) {
      return
    }
    const toDelete = versions.slice(MAX_HISTORY_VERSIONS)
    for (const v of toDelete) {
      this.deleteHistoryVersion(noteId, v.version)
    }
  }

  writeNote(id, encryptedBuffer) {
    const filepath = this.getNotePath(id)
    fs.writeFileSync(filepath, encryptedBuffer)
    return filepath
  }

  async writeNoteStream(id, stream) {
    const filepath = this.getNotePath(id)
    const writeStream = fs.createWriteStream(filepath)
    await streamPipeline(stream, writeStream)
    return filepath
  }

  deleteNote(id) {
    const filepath = this.getNotePath(id)
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath)
    }
    const history = this.listHistory(id)
    for (const v of history) {
      this.deleteHistoryVersion(id, v.version)
    }
    return true
  }

  generateId() {
    return `note_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
}

module.exports = NotesStore
