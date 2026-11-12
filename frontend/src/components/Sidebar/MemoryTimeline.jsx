import React, { useState, useEffect, useCallback } from 'react'
import { formatDistanceToNow, parseISO } from 'date-fns'
import { getMemoryTimeline, searchMemory } from '../../api/client'

function formatRelativeTime(dateStr) {
  if (!dateStr) return ''
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : new Date(dateStr)
    return formatDistanceToNow(date, { addSuffix: true })
  } catch { return '' }
}

export default function MemoryTimeline() {
  const [entries, setEntries] = useState([])
  const [filtered, setFiltered] = useState([])
  const [query, setQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => { loadTimeline() }, [])

  const loadTimeline = async () => {
    setIsLoading(true); setError(null)
    try {
      const data = await getMemoryTimeline()
      const items = Array.isArray(data) ? data : data.entries || data.memories || []
      setEntries(items); setFiltered(items)
    } catch {
      setError('Could not load memory timeline')
    } finally { setIsLoading(false) }
  }

  const handleSearch = useCallback(async (q) => {
    setQuery(q)
    if (!q.trim()) { setFiltered(entries); return }
    setIsLoading(true)
    try {
      const results = await searchMemory(q)
      const items = Array.isArray(results) ? results : results.results || []
      setFiltered(items)
    } catch {
      setFiltered(entries.filter(e => e.content?.toLowerCase().includes(q.toLowerCase())))
    } finally { setIsLoading(false) }
  }, [entries])

  return (
    <div className="memory-timeline">
      <div className="memory-search">
        <svg className="memory-search__icon" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
          <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
        </svg>
        <input
          type="text"
          className="memory-search__input"
          placeholder="Search memories…"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          aria-label="Search memory"
        />
      </div>

      {isLoading ? (
        <div className="memory-empty">Loading…</div>
      ) : error ? (
        <div className="memory-empty" style={{ color: 'var(--error)' }}>{error}</div>
      ) : filtered.length === 0 ? (
        <div className="memory-empty">{query ? 'No matching memories' : 'No memories yet.\nChat to build your memory!'}</div>
      ) : (
        filtered.map((entry, i) => (
          <div key={entry.id || i} className="memory-entry">
            <div className="memory-entry__content">{entry.content?.slice(0, 180)}{entry.content?.length > 180 ? '…' : ''}</div>
            <div className="memory-entry__time">{formatRelativeTime(entry.timestamp || entry.created_at)}</div>
          </div>
        ))
      )}
    </div>
  )
}
