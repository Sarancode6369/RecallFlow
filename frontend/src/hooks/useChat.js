import { useState, useCallback } from 'react'
import useAppStore from '../store/appStore'
import * as api from '../api/client'

export function useChat({ setMIMOState } = {}) {
  const {
    messages,
    isLoading,
    error,
    conversations,
    currentConversationId,
    setMessages,
    addMessage,
    updateLastMessage,
    setLoading,
    setError,
    clearError,
    setCurrentConversation,
    setConversations,
    upsertConversation,
    clearMessages,
  } = useAppStore()

  const [statusMessage, setStatusMessage] = useState(null)

  const loadConversations = useCallback(async () => {
    try {
      const data = await api.getConversations()
      setConversations(Array.isArray(data) ? data : data.conversations || [])
    } catch (err) {
      console.error('Failed to load conversations:', err)
    }
  }, [setConversations])

  const loadMessages = useCallback(
    async (conversationId) => {
      if (!conversationId) return
      setLoading(true)
      clearError()
      try {
        const data = await api.getMessages(conversationId)
        const msgs = Array.isArray(data) ? data : data.messages || []
        // Clean out any past error notices
        const validMsgs = msgs.filter(
          (m) =>
            !m.content?.includes("I'm sorry, I encountered an error") &&
            !m.content?.startsWith('⚠️')
        )
        setMessages(validMsgs)
        setCurrentConversation(conversationId)
      } catch (err) {
        setError(err.message)
        setMIMOState?.('error', 3000)
      } finally {
        setLoading(false)
      }
    },
    [setMessages, setLoading, setError, clearError, setCurrentConversation, setMIMOState]
  )

  const sendMessage = useCallback(
    async (text) => {
      if (!text.trim() || isLoading) return

      clearError()
      const userMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
      }

      addMessage(userMessage)
      setLoading(true)

      // Initial state prediction based on query intent
      const isSearchIntent =
        /\b(search|latest|recent|papers|paper|news|today|current|crypto|price|weather|findings)\b/i.test(
          text
        )
      if (isSearchIntent) {
        setMIMOState?.('searching')
        setStatusMessage('🌐 Searching Tavily Live Web...')
      } else {
        setMIMOState?.('thinking')
        setStatusMessage('🧠 Analyzing request...')
      }

      const tempAssistantId = `assistant-${Date.now()}`
      let streamedContent = ''
      let assistantAdded = false

      try {
        const response = await api.streamMessage(currentConversationId, text, {
          onStatus: (statusData) => {
            if (statusData.stage === 'searching') {
              setMIMOState?.('searching')
              setStatusMessage('🌐 Searching Tavily Live Web...')
            } else if (statusData.stage === 'synthesizing') {
              setMIMOState?.('thinking')
              setStatusMessage('⚡ Grounding & synthesizing findings...')
            }
          },
          onToken: (delta) => {
            streamedContent += delta
            setMIMOState?.('responding')
            setStatusMessage('⚡ Generating verified answer...')

            if (!assistantAdded) {
              assistantAdded = true
              addMessage({
                id: tempAssistantId,
                role: 'assistant',
                content: streamedContent,
                sources: [],
                search_performed: false,
                timestamp: new Date().toISOString(),
              })
            } else {
              updateLastMessage((prev) => ({
                ...prev,
                content: streamedContent,
              }))
            }
          },
          onDone: (doneData) => {
            // Updated with final complete data & sources
            if (assistantAdded) {
              updateLastMessage((prev) => ({
                ...prev,
                content: doneData.content || streamedContent,
                sources: doneData.sources || [],
                search_performed: doneData.search_performed || false,
              }))
            }
          },
        })

        // If streaming didn't add the message, add the complete response now
        if (!assistantAdded) {
          const assistantMessage = {
            id: response.message_id || tempAssistantId,
            role: 'assistant',
            content: response.content || response.answer || response.message || '',
            sources: response.sources || [],
            search_performed: response.search_performed || false,
            timestamp: response.created_at || new Date().toISOString(),
          }
          addMessage(assistantMessage)
        }

        // Update conversation in sidebar
        const convId = response.conversation_id || currentConversationId
        if (convId) {
          setCurrentConversation(convId)
          upsertConversation({
            id: convId,
            title: text.slice(0, 60) + (text.length > 60 ? '…' : ''),
            updated_at: new Date().toISOString(),
          })
        }

        setMIMOState?.('happy', 2500)
        setStatusMessage(
          response.search_performed
            ? '✨ Research verified with live sources!'
            : '✨ Answer ready!'
        )
        setTimeout(() => setStatusMessage(null), 3000)

        return response
      } catch (err) {
        setError(err.message)
        setMIMOState?.('error', 4000)
        setStatusMessage('⚠️ Encountered an issue')
        throw err
      } finally {
        setLoading(false)
      }
    },
    [
      isLoading,
      currentConversationId,
      addMessage,
      updateLastMessage,
      setLoading,
      setError,
      clearError,
      setCurrentConversation,
      upsertConversation,
      setMIMOState,
    ]
  )

  const startNewConversation = useCallback(() => {
    setCurrentConversation(null)
    clearMessages()
    clearError()
    setStatusMessage(null)
    setMIMOState?.('idle')
  }, [setCurrentConversation, clearMessages, clearError, setMIMOState])

  const deleteConversation = useCallback(
    async (id) => {
      try {
        await api.deleteConversation(id)
        useAppStore.getState().removeConversation(id)
      } catch (err) {
        setError(err.message)
      }
    },
    [setError]
  )

  return {
    messages,
    isLoading,
    error,
    conversations,
    currentConversationId,
    statusMessage,
    sendMessage,
    loadConversations,
    loadMessages,
    startNewConversation,
    deleteConversation,
  }
}
