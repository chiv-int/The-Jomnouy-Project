// Formats an ISO date string into a short Reddit-style relative time.
// Never returns negative numbers or "NaN": future or invalid dates fall back cleanly.
export function timeAgo(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime()) || Number.isNaN(now.getTime())) {
    return ''
  }

  const diffMs = now.getTime() - date.getTime()
  if (diffMs < 0) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  const seconds = Math.floor(diffMs / 1000)
  if (seconds < 60) {
    return 'just now'
  }

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return `${minutes} min. ago`
  }

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours} hr. ago`
  }

  const days = Math.floor(hours / 24)
  if (days < 30) {
    return days === 1 ? '1 day ago' : `${days} days ago`
  }

  const months = Math.floor(days / 30)
  if (months < 12) {
    return `${months} mo. ago`
  }

  const years = Math.floor(days / 365)
  return `${Math.max(1, years)} yr. ago`
}

export function formatFullDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
