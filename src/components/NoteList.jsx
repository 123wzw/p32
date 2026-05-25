import React, { memo } from 'react'

function formatDate(isoString) {
  const date = new Date(isoString)
  const now = new Date()
  const diff = now - date

  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`

  return date.toLocaleDateString('zh-CN')
}

function NoteListComponent({ notes, currentNote, onSelectNote, onNewNote }) {
  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <h2>📝 我的笔记</h2>
        <button className="new-note-btn" onClick={onNewNote}>
          + 新建
        </button>
      </div>
      <div className="notes-list">
        {notes.length === 0 ? (
          <div
            style={{
              padding: '24px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: '14px'
            }}
          >
            暂无笔记，点击"新建"开始
          </div>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className={`note-item ${
                currentNote?.id === note.id ? 'active' : ''
              }`}
              onClick={() => onSelectNote(note)}
            >
              <div className="note-title">
                {note.id.replace('note_', '笔记 ')}
              </div>
              <div className="note-meta">
                更新于 {formatDate(note.updatedAt)}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default memo(NoteListComponent)
