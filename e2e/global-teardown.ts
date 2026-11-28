// Playwright runs this after all tests: the two stores of every worker's data folder must still agree (DESIGN 11.4).
// Hundreds of sends, stops and deletions later, that is the evidence that the write order of DESIGN 5.4 holds.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export default function globalTeardown(): void {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const base = join(root, '.e2e-data')
  const folders = existsSync(base) ? readdirSync(base).filter((name) => /^w\d+$/.test(name)).sort() : []
  // A check of nothing would pass.
  if (folders.length === 0) throw new Error(`No e2e data folder under ${base}, so nothing was checked`)

  const script = join(root, 'scripts', 'check-data.ts')
  const failed: string[] = []
  for (const folder of folders) {
    // Without --fix: the report only.
    const run = spawnSync(process.execPath, [script, '--data-dir', join(base, folder)], { encoding: 'utf8' })
    process.stdout.write(`${run.stdout}${run.stderr}`)
    if (run.status !== 0) failed.push(folder)
  }
  if (failed.length > 0) throw new Error(`data:check failed for ${failed.join(', ')} under ${base}`)
}
