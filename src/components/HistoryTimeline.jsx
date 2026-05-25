import { useState, useEffect, useCallback, useRef, memo } from 'react'

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDateTime(isoString) {
  const date = new Date(isoString)
  const now = new Date()
  const diff = now - date

  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`

  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function HistoryTimeline({ note, password, onRestore, onClose }) {
  const [versions, setVersions] = useState([])
  const [loading, setLoading] = useState(true)
  const [previewVersion, setPreviewVersion] = useState(null)
  const [previewContent, setPreviewContent] = useState('')
  const [restoring, setRestoring] = useState(false)
  const previewRef = useRef(null)

  useEffect(() => {
    loadHistory()
  }, [note?.id])

  const loadHistory = useCallback(async () => {
    if (!note?.id || !password) return

    setLoading(true)
    try {
      const result = await window.notesAPI.getHistory(note.id, password)
      if (result.success) {
        setVersions(result.versions)
      }
    } catch (err) {
      console.error('加载历史失败:', err)
    } finally {
      setLoading(false)
    }
  }, [note?.id, password])

  const handlePreview = useCallback(async (version) => {
    if (!note?.id || !password) return

    if (previewVersion === version.version) {
      setPreviewVersion(null)
      setPreviewContent('')
      return
    }

    setPreviewVersion(version.version)
    setPreviewContent('加载中...')

    try {
      const result = await window.notesAPI.readHistoryVersion(
        note.id,
        version.version,
        password
      )
      if (result.success) {
        setPreviewContent(result.content)
        if (previewRef.current) {
          previewRef.current.value = result.content
        }
      } else {
        setPreviewContent(`加载失败: ${result.error}`)
      }
    } catch (err) {
      setPreviewContent(`加载失败: ${err.message}`)
    }
  }, [note?.id, password, previewVersion])

  const handleRestore = useCallback(async (version) => {
    if (!note?.id || !password || restoring) return

    const confirmed = window.confirm(
      `确定要恢复到 ${formatDateTime(version.timestamp)} 的版本吗？\n当前内容将被备份为新版本。`
    )
    if (!confirmed) return

    setRestoring(true)
    try {
      const result = await window.notesAPI.restoreHistoryVersion(
        note.id,
        version.version,
        password
      )
      if (result.success) {
        onRestore && onRestore(version)
      } else {
        alert(`恢复失败: ${result.error}`)
      }
    } catch (err) {
      alert(`恢复失败: ${err.message}`)
    } finally {
      setRestoring(false)
    }
  }, [note?.id, password, restoring, onRestore])

  return (
    <div className="history-panel">
      <div className="history-header">
        <h3>📜 版本历史</h3>
        <button className="history-close-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="history-content">
        <div className="history-timeline">
          {loading ? (
            <div className="history-loading">加载中...</div>
          ) : versions.length === 0 ? (
            <div className="history-empty">暂无历史版本</div>
          ) : (
            versions.map((version, index) => (
              <div
                key={version.version}
                className={`history-item ${
                  previewVersion === version.version ? 'active' : ''
                }`}
              >
                <div className="history-timeline-line">
                  <div className="history-dot" />
                  {index < versions.length - 1 && (
                    <div className="history-line" />
                  )}
                </div>
                <div className="history-item-content">
                  <div
                    className="history-item-header"
                    onClick={() => handlePreview(version)}
                  >
                    <span className="history-time">
                      {formatDateTime(version.timestamp)}
                    </span>
                    <span className="history-size">
                      {formatFileSize(version.size)}
                    </span>
                  </div>
                  {previewVersion === version.version && (
                    <div className="history-preview">
                      <textarea
                        ref={previewRef}
                        className="history-preview-textarea"
                        value={previewContent}
                        readOnly
                      />
                    </div>
                  )}
                  <div className="history-actions">
                    <button
                      className="history-restore-btn"
                      onClick={() => handleRestore(version)}
                      disabled={restoring}
                    >
                      {restoring && previewVersion === version.version
                        ? '恢复中...'
                        : '恢复此版本'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default memo(HistoryTimeline)
