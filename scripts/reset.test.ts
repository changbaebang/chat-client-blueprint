// data:reset deletes a folder, so every deletion here happens two levels deep inside a temporary folder:
// even a broken guard can only reach other temporary files of the same test.
import { afterEach, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { holds, reset } from './reset'

const cleanup: string[] = []
afterEach(() => {
  for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** base/work/project with a data folder, and neighbours that must survive. */
function project() {
  const base = mkdtempSync(join(tmpdir(), 'chat-reset-'))
  cleanup.push(base)
  const work = join(base, 'work')
  const root = join(work, 'project')
  for (const dir of ['data/chats', 'src', 'other/chats']) mkdirSync(join(root, dir), { recursive: true })
  for (const file of ['data/app.db', 'data/chats/cht_a.json', 'src/main.ts', 'other/app.db', '../../keep.txt', '../keep.txt']) {
    writeFileSync(join(root, file), 'x')
  }
  const intact = () =>
    expect([
      existsSync(join(root, 'data/app.db')),
      existsSync(join(root, 'data/chats/cht_a.json')),
      existsSync(join(root, 'src/main.ts')),
      existsSync(join(work, 'keep.txt')),
      existsSync(join(base, 'keep.txt')),
    ]).toEqual([true, true, true, true, true])
  const run = (args: string[] = [], env: Record<string, string> = {}) => {
    const lines: string[] = []
    const code = reset({ root, env, args, write: (line) => void lines.push(line) })
    return { code, out: lines.join('\n') }
  }
  return { base, work, root, intact, run }
}

describe('without --yes', () => {
  test('shows the folder it would remove and removes nothing', () => {
    const { root, run, intact } = project()
    const { code, out } = run()
    expect(code).toBe(0)
    expect(out).toContain(join(root, 'data'))
    expect(out).toContain('--yes')
    intact()
  })

  for (const argument of ['-y', '--yess', '--YES', 'yes', '--yes=false']) {
    test(`${argument} is not --yes`, () => {
      const { run, intact } = project()
      expect(run([argument]).out).toContain('--yes')
      intact()
    })
  }
})

describe('with --yes', () => {
  test('removes the data folder and nothing else', () => {
    const { root, run } = project()
    const { code, out } = run(['--yes'])
    expect(code).toBe(0)
    expect(out).toContain(join(root, 'data'))
    expect(readdirSync(root).sort()).toEqual(['other', 'src'])
  })

  test('removes the folder DATA_DIR names, relative to the project or absolute', () => {
    const first = project()
    expect(first.run(['--yes'], { DATA_DIR: 'other' }).code).toBe(0)
    expect(readdirSync(first.root).sort()).toEqual(['data', 'src'])
    const second = project()
    expect(second.run(['--yes'], { DATA_DIR: join(second.root, 'other') }).code).toBe(0)
    expect(readdirSync(second.root).sort()).toEqual(['data', 'src'])
  })

  test('says so when there is nothing to remove', () => {
    const { run, intact } = project()
    const { code, out } = run(['--yes'], { DATA_DIR: 'missing' })
    expect(code).toBe(0)
    expect(out).toContain('nothing to remove')
    intact()
  })

  for (const dir of ['.', './', 'data/..', '..', '../..']) {
    test(`refuses DATA_DIR=${dir}, which holds the project`, () => {
      const { run, intact } = project()
      const { code, out } = run(['--yes'], { DATA_DIR: dir })
      expect(code).toBe(1)
      expect(out).toContain('refused')
      intact()
    })
  }

  test('refuses the project folder written in full, in any letter case on Windows', () => {
    const { root, run, intact } = project()
    expect(run(['--yes'], { DATA_DIR: root }).code).toBe(1)
    if (process.platform === 'win32') expect(run(['--yes'], { DATA_DIR: root.toUpperCase() }).code).toBe(1)
    intact()
  })

  test('refuses a file', () => {
    const { run, intact } = project()
    const { code, out } = run(['--yes'], { DATA_DIR: 'src/main.ts' })
    expect(code).toBe(1)
    expect(out).toContain('refused')
    intact()
  })

  test('stops on wrong settings before touching anything', () => {
    const { run, intact } = project()
    expect(() => run(['--yes'], { DATA_DIR: '' })).toThrow(/DATA_DIR/)
    intact()
  })
})

// Only the question is asked here: these folders are never handed to a deletion.
describe('holds', () => {
  const here = fileURLToPath(new URL('..', import.meta.url))

  test('a folder holds itself and what is inside it', () => {
    expect(holds(here, here)).toBe(true)
    expect(holds(join(here, '..'), here)).toBe(true)
    expect(holds(process.platform === 'win32' ? here.slice(0, 3) : '/', here)).toBe(true)
  })

  test('not a folder inside, beside, or on another drive', () => {
    expect(holds(join(here, 'data'), here)).toBe(false)
    expect(holds(`${here.replace(/[\\/]$/, '')}-data`, here)).toBe(false)
    if (process.platform === 'win32') expect(holds('Q:\\data', here)).toBe(false)
  })

  test('a name that only starts with two dots is inside', () => {
    expect(holds(here, join(here, '..data'))).toBe(true)
  })
})

describe('bun scripts/reset.ts', () => {
  const script = fileURLToPath(new URL('./reset.ts', import.meta.url))
  const cli = (dir: string, args: string[]) =>
    spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, DATA_DIR: dir } })

  test('shows without --yes and removes with it', () => {
    const { root } = project()
    const dir = join(root, 'data')
    const shown = cli(dir, [])
    expect(shown.status).toBe(0)
    // Checked before the run with --yes: if the script did not read DATA_DIR, it must not run on the real data folder.
    expect(shown.stdout).toContain(dir)
    expect(existsSync(dir)).toBe(true)
    const removed = cli(dir, ['--yes'])
    expect(removed.status).toBe(0)
    expect(existsSync(dir)).toBe(false)
  })

  test('ends with 1 when it refuses', () => {
    const { root } = project()
    const file = join(root, 'src/main.ts')
    const run = cli(file, [])
    expect(run.status).toBe(1)
    expect(run.stdout).toContain('refused')
  })
})
