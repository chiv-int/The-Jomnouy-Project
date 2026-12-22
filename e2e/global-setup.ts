import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { E2E_DATABASE_URL } from './test-env.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export default function globalSetup() {
  const scriptPath = resolve(__dirname, 'scripts/assert-e2e-db.mjs')
  execFileSync(process.execPath, [scriptPath], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  })
}
