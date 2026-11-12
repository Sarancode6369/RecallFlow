import React, { useRef, useEffect, useCallback } from 'react'
import './chat.css'

export default function InputBar({
  onSend,
  isLoading,
  isListening,
  isSpeaking,
  isMuted,
  speechSupported,
  onStartListening,
  onStopListening,
  onStopSpeaking,
  onToggleMute,
  languageMode,
  tamilAvailable,
  onLanguageChange,
}) {
  const textareaRef = useRef(null)
  const [value, setValue] = React.useState('')

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'
  }, [value])

  // Focus on mount
  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  const handleSend = useCallback(() => {
    const trimmed = value.trim()
    if (!trimmed || isLoading) return
    onSend(trimmed)
    setValue('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }, [value, isLoading, onSend])

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  const handleMicClick = useCallback(() => {
    if (isListening) {
      onStopListening?.()
    } else {
      onStartListening?.()
    }
  }, [isListening, onStartListening, onStopListening])

  return (
    <div className="input-bar">
      {isListening && (
        <div className="input-bar__listening-banner">
          <span className="listening-dot" />
          MIMO is listening… speak now
        </div>
      )}

      <div className="input-bar__inner">
        <textarea
          ref={textareaRef}
          className="input-bar__textarea"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isListening ? 'Listening…' : 'Ask MIMO anything…'}
          rows={1}
          disabled={isLoading || isListening}
          aria-label="Message input"
        />

        <div className="input-bar__actions">
          {isSpeaking && (
            <button
              className="input-bar__btn input-bar__btn--stop"
              onClick={onStopSpeaking}
              title="Stop speaking"
              aria-label="Stop speaking"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          )}

          {speechSupported && (
            <>
              {/* Language toggle: EN / தமிழ் */}
              <button
                type="button"
                className={`input-bar__btn input-bar__btn--lang ${languageMode === 'ta' ? 'active' : ''}`}
                onClick={() => {
                  const next = languageMode === 'en' ? 'ta' : languageMode === 'ta' ? 'auto' : 'en'
                  onLanguageChange?.(next)
                }}
                title={`Language: ${languageMode === 'ta' ? 'Tamil (தமிழ்)' : languageMode === 'auto' ? 'Auto-detect' : 'English'}. Click to toggle.`}
                aria-label="Toggle language"
              >
                <span style={{ fontSize: '12px', fontWeight: 700 }}>
                  {languageMode === 'ta' ? 'தமிழ்' : languageMode === 'auto' ? 'AUTO' : 'EN'}
                </span>
              </button>

              <button
                className={`input-bar__btn input-bar__btn--mute ${isMuted ? 'active' : ''}`}
                onClick={onToggleMute}
                title={isMuted ? 'Unmute MIMO' : 'Mute MIMO'}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M16.5 12A4.5 4.5 0 0012 7.5v2.5l2.5 2.5a4.5 4.5 0 002-2.5zM19 11.5a7 7 0 01-.89 3.42l1.42 1.42A8.94 8.94 0 0021 11.5H19zM3.27 3L2 4.27l4.5 4.5H7v3l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18V17h3.5a8.95 8.95 0 01-2.07 1.56L19.73 21 21 19.73 3.27 3zM12 4L9.91 6.09 12 8.18V4z"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
                  </svg>
                )}
              </button>

              <button
                className={`input-bar__btn input-bar__btn--mic ${isListening ? 'active' : ''}`}
                onClick={handleMicClick}
                title={isListening ? 'Stop listening' : 'Start voice input'}
                aria-label={isListening ? 'Stop listening' : 'Voice input'}
              >
                {isListening ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5z"/>
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                    <circle cx="12" cy="12" r="3" fill="var(--error)" opacity="0.8"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5z"/>
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                  </svg>
                )}
              </button>
            </>
          )}

          <button
            className="input-bar__btn input-bar__btn--send"
            onClick={handleSend}
            disabled={!value.trim() || isLoading}
            title="Send message"
            aria-label="Send"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </div>
      </div>

      <p className="input-bar__hint">
        Press <kbd>Enter</kbd> to send · <kbd>Shift+Enter</kbd> for new line
      </p>
    </div>
  )
}
