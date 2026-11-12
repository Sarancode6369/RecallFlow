import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { format, parseISO } from 'date-fns'
import SourceCard from './SourceCard'
import './chat.css'

function formatTimestamp(ts) {
  try {
    const date = typeof ts === 'string' ? parseISO(ts) : new Date(ts)
    return format(date, 'h:mm a')
  } catch {
    return ''
  }
}

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user'
  const hasSources = message.sources && message.sources.length > 0

  return (
    <div className={`message-row ${isUser ? 'message-row--user' : 'message-row--assistant'}`}>
      {!isUser && (
        <div className="message-avatar message-avatar--assistant">
          <span>M</span>
        </div>
      )}

      <div className={`message-bubble ${isUser ? 'message-bubble--user' : 'message-bubble--assistant'}`}>
        <div className="message-content">
          {isUser ? (
            <p className="message-text">{message.content}</p>
          ) : (
            <div className="markdown-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {hasSources && (
          <div className="message-sources">
            <p className="sources-label">Sources</p>
            <div className="sources-list">
              {message.sources.map((source, i) => (
                <SourceCard key={i} source={source} />
              ))}
            </div>
          </div>
        )}

        <div className="message-meta">
          <span className="message-time">{formatTimestamp(message.timestamp)}</span>
        </div>
      </div>

      {isUser && (
        <div className="message-avatar message-avatar--user">
          <span>You</span>
        </div>
      )}
    </div>
  )
}
