import React, { useState } from 'react'
import ConversationList from './ConversationList'
import MemoryTimeline from './MemoryTimeline'
import { useChat } from '../../hooks/useChat'
import useAppStore from '../../store/appStore'
import './sidebar.css'

export default function Sidebar() {
  const [activeTab, setActiveTab] = useState('conversations')
  const [isOpen, setIsOpen] = useState(true)
  const { conversations, currentConversationId, loadMessages, startNewConversation, deleteConversation } = useChat()

  return (
    <>
      {/* Mobile toggle */}
      <button
        className="sidebar__mobile-toggle"
        onClick={() => setIsOpen(o => !o)}
        aria-label="Toggle sidebar"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/>
        </svg>
      </button>

      <aside className={`sidebar ${isOpen ? 'sidebar--open' : 'sidebar--closed'}`}>
        {/* Logo */}
        <div className="sidebar__header">
          <div className="sidebar__logo">
            <span className="sidebar__logo-icon">🤖</span>
            <span className="sidebar__logo-text">RecallFlow</span>
          </div>
          <button className="sidebar__toggle" onClick={() => setIsOpen(false)} aria-label="Collapse sidebar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="sidebar__tabs">
          <button
            className={`sidebar__tab ${activeTab === 'conversations' ? 'sidebar__tab--active' : ''}`}
            onClick={() => setActiveTab('conversations')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
            </svg>
            Chats
          </button>
          <button
            className={`sidebar__tab ${activeTab === 'memory' ? 'sidebar__tab--active' : ''}`}
            onClick={() => setActiveTab('memory')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
            Memory
          </button>
        </div>

        {/* Content */}
        <div className="sidebar__content">
          {activeTab === 'conversations' ? (
            <ConversationList
              conversations={conversations}
              currentConversationId={currentConversationId}
              onSelect={loadMessages}
              onDelete={deleteConversation}
              onNewChat={startNewConversation}
            />
          ) : (
            <MemoryTimeline />
          )}
        </div>

        {/* Footer */}
        <div className="sidebar__footer">
          <p className="sidebar__version">RecallFlow v1.0 · MIMO AI</p>
        </div>
      </aside>

      {/* Collapsed toggle */}
      {!isOpen && (
        <button className="sidebar__expand-btn" onClick={() => setIsOpen(true)} aria-label="Expand sidebar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
          </svg>
        </button>
      )}
    </>
  )
}
