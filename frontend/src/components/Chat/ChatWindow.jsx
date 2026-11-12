import React, { useRef, useEffect, useCallback } from 'react'
import MIMOCompanion from '../MIMO/MIMOCompanion'
import MessageBubble from './MessageBubble'
import InputBar from './InputBar'
import LoadingDots from '../UI/LoadingDots'
import { useChat } from '../../hooks/useChat'
import { useMIMO } from '../../hooks/useMIMO'
import { useSpeech } from '../../hooks/useSpeech'
import './chat.css'

export default function ChatWindow() {
  const { mimoState, setMIMOState } = useMIMO()
  const messagesEndRef = useRef(null)
  const isTypingRef = useRef(false)
  const typingTimeoutRef = useRef(null)

  const { messages, isLoading, error, statusMessage, sendMessage } = useChat({ setMIMOState })

  const handleTranscript = useCallback((transcript) => {
    if (transcript.trim()) {
      handleSend(transcript)
    }
  }, [])

  const handleListeningChange = useCallback((listening) => {
    setMIMOState(listening ? 'listening' : 'idle')
  }, [setMIMOState])

  const handleSpeakingChange = useCallback((speaking) => {
    setMIMOState(speaking ? 'speaking' : 'idle')
  }, [setMIMOState])

  const speech = useSpeech({
    onTranscript: handleTranscript,
    onListeningChange: handleListeningChange,
    onSpeakingChange: handleSpeakingChange,
  })

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading, statusMessage])

  const handleSend = useCallback(
    async (text) => {
      if (!text.trim()) return
      try {
        const result = await sendMessage(text)
        if (result?.content || result?.assistantMessage?.content) {
          const raw = result.content || result.assistantMessage.content
          const plainText = raw
            .replace(/#{1,6}\s/g, '')
            .replace(/\*\*/g, '')
            .replace(/\*/g, '')
            .replace(/`[^`]+`/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .slice(0, 500)
          speech.speak(plainText)
        }
      } catch {
        // Error captured in store
      }
    },
    [sendMessage, speech]
  )

  const handleInputChange = useCallback(() => {
    if (!isTypingRef.current && !isLoading) {
      isTypingRef.current = true
      setMIMOState('typing')
    }
    clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false
      if (!isLoading) setMIMOState('idle')
    }, 1500)
  }, [setMIMOState, isLoading])

  const isEmpty = messages.length === 0

  return (
    <div className="chat-window">
      {/* MIMO Header Area */}
      <div className="chat-window__mimo-area">
        <MIMOCompanion state={mimoState} statusMessage={statusMessage} />
      </div>

      {/* Messages */}
      <div className="chat-window__messages">
        {isEmpty && !isLoading ? (
          <div className="chat-window__empty">
            <div className="empty-state">
              <h2 className="empty-state__title">Hello! I'm MIMO 👋</h2>
              <p className="empty-state__subtitle">
                Your AI research assistant with live web search and persistent memory.
                Ask me to find papers, explain complex topics, or recall past discussions.
              </p>
              <div className="empty-state__suggestions">
                {[
                  '🔍 Search the latest AI research papers',
                  '📄 Find recent research papers about Large Language Models',
                  '🚀 Summarize the latest developments in Generative AI',
                  '⚖️ Explain the difference between RAG and fine-tuning',
                  '📊 Summarize research findings',
                  '🧠 What did we discuss earlier?',
                ].map((s, i) => (
                  <button
                    key={i}
                    className="suggestion-chip"
                    onClick={() => handleSend(s.replace(/^[^\s]+\s/, ''))}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <MessageBubble key={msg.id || `${msg.role}-${msg.timestamp}`} message={msg} />
            ))}

            {isLoading && (
              <div className="message-row message-row--assistant">
                <div className="message-avatar message-avatar--assistant">
                  <span>M</span>
                </div>
                <div className="message-bubble message-bubble--assistant message-bubble--loading">
                  <div className="research-loading-indicator">
                    <LoadingDots />
                    <span className="research-loading-text">
                      {statusMessage || 'MIMO is researching...'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="chat-error">
                <span className="chat-error__icon">⚠️</span>
                <span>{error}</span>
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div
        className="chat-window__input"
        onClick={handleInputChange}
        onKeyDown={handleInputChange}
      >
        <InputBar
          onSend={handleSend}
          isLoading={isLoading}
          isListening={speech.isListening}
          isSpeaking={speech.isSpeaking}
          isMuted={speech.isMuted}
          speechSupported={speech.supported}
          onStartListening={speech.startListening}
          onStopListening={speech.stopListening}
          onStopSpeaking={speech.stopSpeaking}
          onToggleMute={speech.toggleMute}
          languageMode={speech.languageMode}
          tamilAvailable={speech.tamilAvailable}
          onLanguageChange={speech.setLanguage}
        />
      </div>
    </div>
  )
}
