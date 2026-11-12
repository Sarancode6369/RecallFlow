import React from 'react'
import { format, parseISO } from 'date-fns'

function getFavicon(url) {
  try {
    const domain = new URL(url).hostname
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=16`
  } catch {
    return null
  }
}

function formatDate(dateStr) {
  if (!dateStr) return null
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy')
  } catch {
    try {
      return format(new Date(dateStr), 'MMM d, yyyy')
    } catch {
      return null
    }
  }
}

export default function SourceCard({ source }) {
  if (!source) return null

  const { title, url, published_date, snippet } = source
  const favicon = url ? getFavicon(url) : null
  const dateStr = formatDate(published_date)

  return (
    <a
      href={url || '#'}
      target="_blank"
      rel="noopener noreferrer"
      className="source-card"
      title={url}
    >
      <div className="source-card__header">
        {favicon && (
          <img
            src={favicon}
            alt=""
            className="source-card__favicon"
            onError={(e) => { e.target.style.display = 'none' }}
          />
        )}
        <span className="source-card__title">{title || url || 'Source'}</span>
      </div>
      {snippet && (
        <p className="source-card__snippet">{snippet.slice(0, 120)}{snippet.length > 120 ? '…' : ''}</p>
      )}
      {dateStr && <span className="source-card__date">{dateStr}</span>}
    </a>
  )
}
