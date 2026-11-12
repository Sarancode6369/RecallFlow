import React, { useState, useCallback } from 'react'
import { formatDistanceToNow, parseISO } from 'date-fns'

function formatRelativeTime(dateStr) {
  if (!dateStr) return ''
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : new Date(dateStr)
    return formatDistanceToNow(date, { addSuffix: true })
  } catch {
    return ''
  }
}

export default function ConversationList({ conversations, currentConversationId, onSelect, onDelete, onNewChat }) {
  const [deletingId, setDeletingId] = useState(null)

  const handleDelete = useCallback(async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Delete this conversation?')) return
    setDeletingId(id)
    try { await onDelete(id) } finally { setDeletingId(null) }
  }, [onDelete])

  return (
    <div>
      <button className="conv-list__new-btn" onClick={onNewChat}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
        </svg>
        New Chat
      </button>

      {conversations.length === 0 ? (
        <div className="conv-list__empty">
          <p>No conversations yet</p>
          <p style={{ marginTop: 6, fontSize: '0.75rem' }}>Send a message to start!</p>
        </div>
      ) : (
        conversations.map((conv) => (
          <div
            key={conv.id}
            className={`conv-item ${currentConversationId === conv.id ? 'conv-item--active' : ''}`}
            onClick={() => onSelect(conv.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelect(conv.id)}
          >
            <span className="conv-item__icon">💬</span>
            <div className="conv-item__info">
              <div className="conv-item__title">{conv.title || 'Untitled'}</div>
              <div className="conv-item__time">{formatRelativeTime(conv.updated_at || conv.created_at)}</div>
            </div>
            <button
              className="conv-item__delete"
              onClick={(e) => handleDelete(e, conv.id)}
              disabled={deletingId === conv.id}
              title="Delete"
              aria-label="Delete conversation"
            >
              {deletingId === conv.id ? '…' : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                </svg>
              )}
            </button>
          </div>
        ))
      )}
    </div>
  )
}
