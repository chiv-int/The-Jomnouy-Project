import { describe, expect, it } from 'vitest'
import { timeAgo } from '@/utils/timeAgo'

const NOW = new Date('2026-12-28T12:00:00.000Z')

function minusSeconds(seconds: number): string {
  return new Date(NOW.getTime() - seconds * 1000).toISOString()
}

describe('timeAgo', () => {
  it('returns "just now" for 0 to 59 seconds ago', () => {
    expect(timeAgo(minusSeconds(0), NOW)).toBe('just now')
    expect(timeAgo(minusSeconds(59), NOW)).toBe('just now')
  })

  it('returns minutes starting at 60 seconds up to 59 minutes', () => {
    expect(timeAgo(minusSeconds(60), NOW)).toBe('1 min. ago')
    expect(timeAgo(minusSeconds(5 * 60), NOW)).toBe('5 min. ago')
    expect(timeAgo(minusSeconds(59 * 60), NOW)).toBe('59 min. ago')
  })

  it('returns hours starting at 60 minutes up to 23 hours', () => {
    expect(timeAgo(minusSeconds(60 * 60), NOW)).toBe('1 hr. ago')
    expect(timeAgo(minusSeconds(3 * 60 * 60), NOW)).toBe('3 hr. ago')
    expect(timeAgo(minusSeconds(23 * 60 * 60), NOW)).toBe('23 hr. ago')
  })

  it('returns singular and plural days', () => {
    expect(timeAgo(minusSeconds(24 * 60 * 60), NOW)).toBe('1 day ago')
    expect(timeAgo(minusSeconds(2 * 24 * 60 * 60), NOW)).toBe('2 days ago')
    expect(timeAgo(minusSeconds(29 * 24 * 60 * 60), NOW)).toBe('29 days ago')
  })

  it('returns months and years', () => {
    expect(timeAgo(minusSeconds(30 * 24 * 60 * 60), NOW)).toBe('1 mo. ago')
    expect(timeAgo(minusSeconds(95 * 24 * 60 * 60), NOW)).toBe('3 mo. ago')
    expect(timeAgo(minusSeconds(365 * 24 * 60 * 60), NOW)).toBe('1 yr. ago')
    expect(timeAgo(minusSeconds(2 * 365 * 24 * 60 * 60), NOW)).toBe('2 yr. ago')
  })

  it('handles future dates without negative numbers or NaN', () => {
    const future = new Date('2027-01-15T12:00:00.000Z').toISOString()
    const result = timeAgo(future, NOW)
    expect(result).toContain('2027')
    expect(result).not.toContain('-')
    expect(result).not.toContain('NaN')
  })

  it('returns an empty string for invalid date strings', () => {
    expect(timeAgo('not-a-date', NOW)).toBe('')
    expect(timeAgo('', NOW)).toBe('')
  })
})
