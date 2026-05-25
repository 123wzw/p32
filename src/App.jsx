import { useState, useEffect, useCallback, useRef } from 'react'
import PasswordModal from './components/PasswordModal'
import NoteList from './components/NoteList'
import NoteEditor from './components/NoteEditor'
import HistoryTimeline from './components/HistoryTimeline'

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [hasPassword, setHasPassword] = useState(null)
  const [notes, setNotes] = useState([])
  const [currentNote, setCurrentNote] = useState(null)
  const [toast, setToast] = useState(null)
  const [showHistory, setShowHistory] = useState(false)

  const passwordRef = useRef('')
  const editorRef = useRef(null)
  const toastTimerRef = useRef(null)

  useEffect(() => {
    checkPassword()
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const showToast = useCallback((message, type) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast({ message, type })
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 2500)
  }, [])

  async function checkPassword() {
    const result = await window.notesAPI.hasPassword()
    setHasPassword(result)
  }

  const loadNotes = useCallback(async () => {
    const result = await window.notesAPI.listNotes(passwordRef.current)
    if (result.success) {
      setNotes(result.notes)
    }
  }, [])

  const handleSetPassword = useCallback(async (pwd) => {
    const result = await window.notesAPI.setPassword(pwd)
    if (result.success) {
      passwordRef.current = pwd
      setIsAuthenticated(true)
      setHasPassword(true)
      loadNotes()
    }
  }, [loadNotes])

  const handleAuth = useCallback(async (pwd) => {
    const result = await window.notesAPI.auth(pwd)
    if (result.success) {
      passwordRef.current = pwd
      setIsAuthenticated(true)
      loadNotes()
      return { success: true }
    }
    return result
  }, [loadNotes])

  const handleNewNote = useCallback(() => {
    setCurrentNote(null)
    setShowHistory(false)
    if (editorRef.current) {
      editorRef.current.clearContent()
    }
  }, [])

  const handleSelectNote = useCallback(async (note) => {
    setShowHistory(false)
    const result = await window.notesAPI.readNote(note.id, passwordRef.current)
    if (result.success) {
      setCurrentNote(note)
      if (editorRef.current) {
        editorRef.current.setContent(result.content)
      }
    } else {
      showToast(result.error, 'error')
    }
  }, [showToast])

  const handleSave = useCallback(async () => {
    const content = editorRef.current?.getContent() || ''
    if (!content.trim() && !currentNote) {
      showToast('笔记内容为空', 'error')
      return
    }

    const id = currentNote?.id || null
    const result = await window.notesAPI.saveNote(
      id,
      content,
      passwordRef.current
    )
    if (result.success) {
      await loadNotes()
      if (!currentNote) {
        const newNote = {
          id: result.id,
          filename: `${result.id}.enc`
        }
        setCurrentNote(newNote)
      }
      showToast('保存成功', 'success')
    } else {
      showToast(result.error, 'error')
    }
  }, [currentNote, loadNotes, showToast])

  const handleDelete = useCallback(async () => {
    if (!currentNote) return
    const confirmed = window.confirm('确定要删除这个笔记吗？所有历史版本也将被删除。')
    if (!confirmed) return

    const result = await window.notesAPI.deleteNote(
      currentNote.id,
      passwordRef.current
    )
    if (result.success) {
      setCurrentNote(null)
      setShowHistory(false)
      if (editorRef.current) {
        editorRef.current.clearContent()
      }
      await loadNotes()
      showToast('删除成功', 'success')
    }
  }, [currentNote, loadNotes, showToast])

  const handleToggleHistory = useCallback(() => {
    setShowHistory((prev) => !prev)
  }, [])

  const handleRestoreVersion = useCallback(async (version) => {
    if (!currentNote) return

    const result = await window.notesAPI.readNote(
      currentNote.id,
      passwordRef.current
    )
    if (result.success) {
      if (editorRef.current) {
        editorRef.current.setContent(result.content)
      }
      await loadNotes()
      showToast('恢复成功', 'success')
      setShowHistory(false)
    } else {
      showToast(result.error, 'error')
    }
  }, [currentNote, loadNotes, showToast])

  if (hasPassword === null) {
    return (
      <div className="lock-screen">
        <div className="lock-icon">🔒</div>
        <div className="lock-title">安全笔记</div>
        <div className="lock-subtitle">正在加载...</div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <>
        <PasswordModal
          mode={hasPassword ? 'auth' : 'setup'}
          onSubmit={hasPassword ? handleAuth : handleSetPassword}
        />
        {toast && (
          <div className={`toast toast-${toast.type}`}>{toast.message}</div>
        )}
      </>
    )
  }

  return (
    <div className="app">
      <NoteList
        notes={notes}
        currentNote={currentNote}
        onSelectNote={handleSelectNote}
        onNewNote={handleNewNote}
      />
      <NoteEditor
        ref={editorRef}
        note={currentNote}
        onSave={handleSave}
        onDelete={handleDelete}
        onToggleHistory={handleToggleHistory}
        showHistory={showHistory}
      />
      {showHistory && currentNote && (
        <HistoryTimeline
          note={currentNote}
          password={passwordRef.current}
          onRestore={handleRestoreVersion}
          onClose={() => setShowHistory(false)}
        />
      )}
      {toast && (
        <div className={`toast toast-${toast.type}`}>{toast.message}</div>
      )}
    </div>
  )
}
