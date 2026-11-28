// The web code must not see Node's globals: tsconfig.web.json checks it without the node types.
import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
// Inside node_modules, so nothing lands in the repository and the type packages still resolve.
const cache = join(root, 'node_modules/.cache')
mkdirSync(cache, { recursive: true })
const dir = mkdtempSync(join(cache, 'tsconfig-web-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** Type checks one file with the compiler options of tsconfig.web.json. */
function check(source: string) {
  writeFileSync(join(dir, 'probe.ts'), source)
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({ extends: join(root, 'tsconfig.web.json'), include: ['probe.ts'], exclude: [] }),
  )
  const tsc = join(root, 'node_modules/typescript/bin/tsc')
  const run = spawnSync(process.execPath, [tsc, '--noEmit', '-p', dir], { encoding: 'utf8' })
  return { status: run.status, output: `${run.stdout}${run.stderr}` }
}

describe('tsconfig.web.json', () => {
  test('browser code type checks', () => {
    expect(check('export const title = document.title\n')).toEqual({ status: 0, output: '' })
  })

  test('process and Buffer are unknown to web code', () => {
    // Without this, a missing config would pass too: the compiler's own defaults know neither name.
    expect(check('export const title = document.title\n').output).toBe('')
    const { status, output } = check('export const probe = [process.env.HOME, Buffer.from("x")]\n')
    expect(status).not.toBe(0)
    expect(output).toContain("Cannot find name 'process'")
    expect(output).toContain("Cannot find name 'Buffer'")
  })

  test('typecheck runs it over src, without the files that run in Node', () => {
    const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts as Record<string, string>
    expect(scripts.typecheck).toContain('tsconfig.web.json')
    expect(scripts.build).toContain('bun run typecheck')
    const config = readFileSync(join(root, 'tsconfig.web.json'), 'utf8')
    expect(config).toContain('"src"')
    expect(config).toContain('"**/*.e2e.ts"')
  })
})
