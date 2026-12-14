// Shared validation helpers reused by SignUpView and SettingsView.

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/
export const LOWERCASE_USERNAME_RE = /^[a-z0-9_]{3,20}$/
export const PHONE_RE = /^\+?\d{8,15}$/

export function validatePassword(value: string): string {
  const hasNumber = /\d/.test(value)
  if (value.length < 8 || value.length > 72 || !hasNumber) {
    return 'Password must be 8 to 72 characters and include a number.'
  }
  return ''
}

export function cleanPhoneNumber(raw: string): string {
  return raw.replace(/[\s-]+/g, '')
}

export function validatePhoneNumber(raw: string): string {
  const cleaned = cleanPhoneNumber(raw)
  if (!PHONE_RE.test(cleaned)) {
    return 'Enter 8 to 15 digits, with an optional leading +.'
  }
  return ''
}

// Masks the middle digits of a saved phone number (e.g. "+85512345678" -> "+855******78").
export function maskPhoneNumber(phone: string): string {
  const startLen = phone.startsWith('+') ? 4 : 3
  const endLen = 2
  if (phone.length <= startLen + endLen) return phone
  const hiddenCount = phone.length - startLen - endLen
  return `${phone.slice(0, startLen)}${'*'.repeat(hiddenCount)}${phone.slice(-endLen)}`
}
