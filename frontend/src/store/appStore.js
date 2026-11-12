import { create } from 'zustand'

const useAppStore = create((set, get) => ({
  // State
  conversations: [],
  currentConversationId: null,
  messages: [],
  isLoading: false,
  error: null,
  theme: 'dark',

  // Actions
  setConversations: (conversations) => set({ conversations }),

  setCurrentConversation: (id) => set({ currentConversationId: id }),

  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),

  setMessages: (messages) => set({ messages }),

  updateLastMessage: (updater) =>
    set((state) => {
      const msgs = [...state.messages]
      if (msgs.length === 0) return state
      msgs[msgs.length - 1] = updater(msgs[msgs.length - 1])
      return { messages: msgs }
    }),

  setLoading: (isLoading) => set({ isLoading }),

  setError: (error) => set({ error }),

  clearError: () => set({ error: null }),

  toggleTheme: () =>
    set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),

  clearMessages: () => set({ messages: [] }),

  // Add or update conversation in list
  upsertConversation: (conversation) =>
    set((state) => {
      const existing = state.conversations.find(c => c.id === conversation.id)
      if (existing) {
        return {
          conversations: state.conversations.map(c =>
            c.id === conversation.id ? { ...c, ...conversation } : c
          )
        }
      }
      return { conversations: [conversation, ...state.conversations] }
    }),

  removeConversation: (id) =>
    set((state) => ({
      conversations: state.conversations.filter(c => c.id !== id),
      currentConversationId:
        state.currentConversationId === id ? null : state.currentConversationId,
      messages:
        state.currentConversationId === id ? [] : state.messages
    }))
}))

export default useAppStore
