import { useEffect, useState } from 'react'

export default function FeedbackBanner({ type = 'success', children, className = '' }) {
  const isError = type === 'error'
  const [dismissedMessage, setDismissedMessage] = useState('')
  const message = String(children)

  useEffect(() => {
    if (isError) return undefined
    const timeoutId = window.setTimeout(() => setDismissedMessage(message), 5000)
    return () => window.clearTimeout(timeoutId)
  }, [isError, message])

  if (!isError && dismissedMessage === message) return null

  return (
    <div
      className={`feedback-banner is-${type}${isError ? '' : ' is-toast'}${className ? ` ${className}` : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <span className="feedback-banner-icon" aria-hidden="true">
        {isError ? '!' : '✓'}
      </span>
      <span>{children}</span>
      {!isError && (
        <button
          className="feedback-banner-dismiss"
          type="button"
          aria-label="Dismiss notification"
          onClick={() => setDismissedMessage(message)}
        >
          ×
        </button>
      )}
    </div>
  )
}
