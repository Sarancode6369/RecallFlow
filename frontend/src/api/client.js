import axios from 'axios'

const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 90000,
})

// Response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred while communicating with RecallFlow backend'
    return Promise.reject(new Error(message))
  }
)

/**
 * Send a chat message (Standard REST POST)
 * @param {string|null} conversationId
 * @param {string} message
 * @returns {Promise<{conversation_id: string, message_id: string, content: string, sources: Array, search_performed: boolean}>}
 */
export function sendMessage(conversationId, message) {
  return apiClient.post('/chat/', {
    conversation_id: conversationId,
    message,
  })
}

/**
 * Stream a chat message via SSE
 * @param {string|null} conversationId
 * @param {string} message
 * @param {object} callbacks - { onStatus, onToken, onDone, onError }
 * @returns {Promise<object>} - resolves with final response
 */
export async function streamMessage(conversationId, message, { onStatus, onToken, onDone, onError }) {
  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversation_id: conversationId,
        message,
      }),
    })

    if (!response.ok) {
      let errDetail = 'Streaming request failed'
      try {
        const errJson = await response.json()
        errDetail = errJson.detail || errDetail
      } catch {
        // ignore
      }
      throw new Error(errDetail)
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let finalPayload = null

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n\n')
      buffer = lines.pop() // keep last partial chunk

      for (const block of lines) {
        if (!block.trim()) continue
        const eventMatch = block.match(/^event:\s*(\w+)/m)
        const dataMatch = block.match(/^data:\s*(.+)$/m)
        if (!eventMatch || !dataMatch) continue

        const eventType = eventMatch[1]
        try {
          const parsedData = JSON.parse(dataMatch[1])
          if (eventType === 'status') {
            onStatus?.(parsedData)
          } else if (eventType === 'token') {
            onToken?.(parsedData.delta || '')
          } else if (eventType === 'done') {
            finalPayload = parsedData
            onDone?.(parsedData)
          }
        } catch {
          // ignore parsing error for chunk
        }
      }
    }

    if (finalPayload) {
      return finalPayload
    }

    // Fallback if done event wasn't sent
    return await sendMessage(conversationId, message)
  } catch (err) {
    onError?.(err)
    // Fallback to standard request
    return await sendMessage(conversationId, message)
  }
}

/**
 * Get all conversations
 */
export function getConversations() {
  return apiClient.get('/conversations/')
}

/**
 * Get messages for a conversation
 */
export function getMessages(conversationId) {
  return apiClient.get(`/conversations/${conversationId}/messages`)
}

/**
 * Delete a conversation
 */
export function deleteConversation(conversationId) {
  return apiClient.delete(`/conversations/${conversationId}`)
}

/**
 * Search memory
 */
export function searchMemory(query) {
  return apiClient.get('/memory/search', { params: { q: query } })
}

/**
 * Get memory timeline
 */
export function getMemoryTimeline() {
  return apiClient.get('/memory/timeline')
}

export default apiClient
