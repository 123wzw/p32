const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('notesAPI', {
  hasPassword: () => ipcRenderer.invoke('app:has-password'),

  setPassword: (password) =>
    ipcRenderer.invoke('app:set-password', password),

  auth: (password) => ipcRenderer.invoke('app:auth', password),

  listNotes: (password) => ipcRenderer.invoke('notes:list', password),

  readNote: (id, password) =>
    ipcRenderer.invoke('notes:read', { id, password }),

  saveNote: (id, content, password) =>
    ipcRenderer.invoke('notes:save', { id, content, password }),

  deleteNote: (id, password) =>
    ipcRenderer.invoke('notes:delete', { id, password }),

  getHistory: (noteId, password) =>
    ipcRenderer.invoke('notes:history', { noteId, password }),

  readHistoryVersion: (noteId, version, password) =>
    ipcRenderer.invoke('notes:history:read', { noteId, version, password }),

  restoreHistoryVersion: (noteId, version, password) =>
    ipcRenderer.invoke('notes:history:restore', { noteId, version, password })
})
