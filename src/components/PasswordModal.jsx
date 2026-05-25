import { useState, useEffect, useCallback } from 'react'

export default function PasswordModal({ mode, onSubmit }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setPassword('')
    setConfirmPassword('')
    setError('')
    setLoading(false)
  }, [mode])

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault()
      if (loading) return

      setError('')
      setLoading(true)

      if (mode === 'setup') {
        if (password.length < 6) {
          setError('密码至少需要 6 个字符')
          setLoading(false)
          return
        }
        if (password !== confirmPassword) {
          setError('两次输入的密码不一致')
          setLoading(false)
          return
        }
      }

      if (mode === 'auth') {
        const result = await onSubmit(password)
        if (!result.success) {
          setError(result.error || '认证失败')
          setLoading(false)
          return
        }
      } else {
        await onSubmit(password)
      }

      setLoading(false)
    },
    [mode, password, confirmPassword, onSubmit, loading]
  )

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-title">
          {mode === 'setup' ? '设置主密码' : '输入主密码'}
        </div>
        <div className="modal-desc">
          {mode === 'setup'
            ? '请设置一个安全的主密码，用于加密您的笔记'
            : '请输入您的主密码以解锁笔记'}
        </div>
        <form onSubmit={handleSubmit}>
          <input
            type="password"
            className="modal-input"
            placeholder={mode === 'setup' ? '输入新密码' : '输入密码'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            disabled={loading}
            autoComplete="new-password"
          />
          {mode === 'setup' && (
            <input
              type="password"
              className="modal-input"
              placeholder="确认密码"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={loading}
              autoComplete="new-password"
            />
          )}
          {error && <div className="modal-error">{error}</div>}
          <button type="submit" className="modal-btn" disabled={loading}>
            {loading ? '处理中...' : mode === 'setup' ? '设置密码' : '解锁'}
          </button>
          {mode === 'setup' && (
            <div className="modal-hint">
              请牢记您的主密码，忘记后无法恢复
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
