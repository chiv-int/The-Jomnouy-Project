// Refuses to proceed unless DATABASE_URL points to a dedicated database ending with "_e2e".
const rawUrl = process.env.DATABASE_URL

if (!rawUrl) {
  console.error('Refusing to run E2E setup: DATABASE_URL is not set.')
  process.exit(1)
}

let dbName = ''
try {
  const parsed = new URL(rawUrl)
  dbName = parsed.pathname.replace(/^\//, '').split('/')[0] ?? ''
} catch {
  console.error(`Refusing to run E2E setup: invalid DATABASE_URL "${rawUrl}".`)
  process.exit(1)
}

if (!dbName.endsWith('_e2e')) {
  console.error(
    `Refusing to run E2E setup: database "${dbName}" does not end with "_e2e".`,
  )
  process.exit(1)
}

console.log(`[e2e-db-guard] OK: database "${dbName}" ends with "_e2e".`)
