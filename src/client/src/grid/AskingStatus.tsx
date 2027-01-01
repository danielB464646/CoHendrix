import { useEffect, useState } from 'react'

interface AskingStatusProps {
  onCancel: () => void
}

// Shown while the LLM works: how long it has taken, and a way out.
export default function AskingStatus({ onCancel }: AskingStatusProps) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    )
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="outcome-actions">
      <span role="status">
        Asking the LLM. A good edit can take a few minutes.
      </span>
      {/* Outside the status, so a screen reader does not read every second. */}
      <span>{formatTime(seconds)}</span>
      <button type="button" onClick={onCancel}>
        Cancel request
      </button>
    </div>
  )
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
