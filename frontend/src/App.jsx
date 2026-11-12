import { useEffect } from 'react'
import Sidebar from './components/Sidebar/Sidebar'
import ChatWindow from './components/Chat/ChatWindow'
import ThemeToggle from './components/UI/ThemeToggle'
import { useChat } from './hooks/useChat'
import useAppStore from './store/appStore'
import './styles/theme.css'
import './styles/global.css'
import './App.css'

export default function App() {
  const theme = useAppStore((s) => s.theme)
  const { loadConversations } = useChat()

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Load conversations on mount
  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="app-main">
        <div className="app-topbar">
          <div className="app-brand">
            <span className="app-brand__logo">⟳</span>
            <span className="app-brand__name">RecallFlow</span>
            <span className="app-brand__tag">AI Research Agent</span>
          </div>
          <ThemeToggle />
        </div>
        <ChatWindow />
      </main>
    </div>
  )
}
