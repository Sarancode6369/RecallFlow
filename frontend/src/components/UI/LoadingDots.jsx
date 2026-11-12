import './ui.css'

export default function LoadingDots() {
  return (
    <div className="loading-dots" aria-label="Loading">
      <div className="loading-dots__dot" />
      <div className="loading-dots__dot" />
      <div className="loading-dots__dot" />
    </div>
  )
}
