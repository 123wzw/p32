import { forwardRef, useImperativeHandle, useRef, useEffect } from 'react'

const NoteEditor = forwardRef(function NoteEditor(
  { note, onSave, onDelete, onToggleHistory, showHistory },
  ref
) {
  const textareaRef = useRef(null)

  useImperativeHandle(
    ref,
    () => ({
      getContent: () => textareaRef.current?.value || '',
      setContent: (content) => {
        if (textareaRef.current) {
          textareaRef.current.value = content
        }
      },
      clearContent: () => {
        if (textareaRef.current) {
          textareaRef.current.value = ''
        }
      }
    }),
    []
  )

  useEffect(() => {
    if (!note && textareaRef.current) {
      textareaRef.current.value = ''
    }
  }, [note])

  if (!note) {
    return (
      <div className="editor">
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
          <p>选择一个笔记或创建新笔记开始</p>
        </div>
      </div>
    )
  }

  return (
    <div className="editor">
      <div className="editor-toolbar">
        <input
          type="text"
          className="editor-title"
          placeholder="笔记标题（可选）"
          value={note ? note.id.replace('note_', '笔记 ') : '新笔记'}
          disabled
        />
        {note && (
          <button
            className={`history-btn ${showHistory ? 'active' : ''}`}
            onClick={onToggleHistory}
            title="版本历史"
          >
            📜 历史
          </button>
        )}
        {note && (
          <button className="delete-btn" onClick={onDelete}>
            删除
          </button>
        )}
        <button className="save-btn" onClick={onSave}>
          💾 保存
        </button>
      </div>
      <div className="editor-content">
        <textarea
          ref={textareaRef}
          className="editor-textarea"
          placeholder="开始书写你的笔记..."
        />
      </div>
    </div>
  )
})

export default NoteEditor
