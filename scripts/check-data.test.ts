// data:check over data folders in temporary places. --fix changes data, so no test here can reach the real data
// folder: the function gets a temporary project root, and the command line gets a temporary --data-dir.
import { afterEach, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openStores } from '../server/stores'
import { answer, captureLog, documentFiles, seedChat, seedDiscrepancies, seedUsers, tempDataDir, userMessage } from '../server/test-stores'
import { checkData } from './check-data'

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const step of cleanup.splice(0).reverse()) step()
})

/** A temporary project folder whose data folder holds what seed puts there. */
async function project(kind: 'healthy' | 'disagreeing' | 'fixable' | 'none' = 'disagreeing') {
  const folder = tempDataDir()
  cleanup.push(folder.remove)
  const root = folder.dir
  const data = join(root, 'data')
  let seeded: Awaited<ReturnType<typeof seedDiscrepancies>> | undefined
  if (kind !== 'none') {
    mkdirSync(data)
    const stores = await openStores(data, { log: captureLog().log })
    if (kind === 'disagreeing') seeded = await seedDiscrepancies(stores, data)
    else {
      await seedUsers(stores)
      await seedChat(stores, 1, [userMessage(1), answer(2, 'SECRET', kind === 'fixable' ? 'streaming' : 'completed')])
    }
    stores.close()
  }
  const run = async (args: string[] = [], env: Record<string, string> = {}) => {
    const lines: string[] = []
    const code = await checkData({ root, env, args, write: (line) => void lines.push(line) })
    return { code, out: lines.join('\n') }
  }
  return { root, data, run, seeded: seeded as NonNullable<typeof seeded> }
}

describe('without --fix', () => {
  test('ends with 0 on data that agrees', async () => {
    const { data, run } = await project('healthy')
    const { code, out } = await run()
    expect(code).toBe(0)
    expect(out).toContain('[ok] data:check')
    expect(out).toContain(data)
  })

  test('lists every issue, ends with 1 and changes nothing', async () => {
    const { data, run, seeded } = await project()
    const files = documentFiles(data)
    const { code, out } = await run()
    expect(code).toBe(1)
    expect(out).toContain('[fail] data:check')
    for (const [kind, subject] of [
      ['temp_file', seeded.temporary],
      ['orphan_document', seeded.orphan],
      ['streaming_left', seeded.streamingText],
      ['streaming_left', seeded.streamingEmpty],
      ['owner_mismatch', seeded.wrongOwner],
      ['summary_mismatch', seeded.wrongCount],
      ['summary_mismatch', seeded.wrongTime],
    ]) {
      expect(out.split('\n').some((line) => line.includes(kind as string) && line.includes(subject as string))).toBe(true)
    }
    expect(out).not.toContain('SECRET')
    expect(documentFiles(data)).toEqual(files)
    // A second report finds the same.
    expect((await run()).out).toBe(out)
  })
})

describe('with --fix', () => {
  test('fixes what can be fixed and ends with 1 while something is left', async () => {
    const { data, run, seeded } = await project()
    const { code, out } = await run(['--fix'])
    expect(code).toBe(1)
    expect(out).toContain('recovery.fixed')
    expect(out).not.toContain('SECRET')
    expect(Object.keys(documentFiles(data))).not.toContain(`${seeded.orphan}.json`)
    const after = await run()
    expect(after.code).toBe(1)
    expect(after.out).toContain('owner_mismatch')
    expect(after.out).not.toContain('streaming_left')
  })

  test('ends with 0 when everything could be fixed', async () => {
    const { run } = await project('fixable')
    expect((await run()).code).toBe(1)
    expect((await run(['--fix'])).code).toBe(0)
    expect((await run()).code).toBe(0)
  })
})

describe('the folder', () => {
  test('is the one --data-dir names, relative to the project or absolute, with or without =', async () => {
    const { root, data, run } = await project('fixable')
    for (const args of [['--data-dir', 'data'], ['--data-dir=data'], ['--data-dir', data], [`--data-dir=${data}`]]) {
      const { code, out } = await run(args, { DATA_DIR: 'elsewhere' })
      expect({ args, code }).toEqual({ args, code: 1 })
      expect(out).toContain(data)
    }
    expect(existsSync(join(root, 'elsewhere'))).toBe(false)
  })

  test('is DATA_DIR when --data-dir is not given', async () => {
    const { root, run } = await project('fixable')
    expect((await run([], { DATA_DIR: 'data' })).code).toBe(1)
    expect((await run([], { DATA_DIR: 'elsewhere' })).code).toBe(0)
    expect(existsSync(join(root, 'elsewhere'))).toBe(false)
  })

  test('that does not exist yet has nothing to check, and is not created', async () => {
    const { root, run } = await project('none')
    for (const args of [[], ['--fix']]) {
      const { code, out } = await run(args)
      expect(code).toBe(0)
      expect(out).toContain('nothing to check')
    }
    expect(readdirSync(root)).toEqual([])
  })

  test('named by --data-dir must exist', async () => {
    const { root, run } = await project('none')
    const { code, out } = await run(['--data-dir', 'tpyo'])
    expect(code).toBe(1)
    expect(out).toContain('tpyo')
    expect(readdirSync(root)).toEqual([])
  })

  test('with a database and no documents folder is checked without creating the folder', async () => {
    const { data, run } = await project('healthy')
    rmSync(join(data, 'chats'), { recursive: true })
    const { out } = await run()
    expect(out).toContain('summary_mismatch')
    expect(existsSync(join(data, 'chats'))).toBe(false)
  })

  // ADR-023
  for (const args of [[], ['--fix']]) {
    test(`with documents and no database is refused${args.length ? ' even with --fix' : ''}`, async () => {
      const { data, run } = await project('none')
      mkdirSync(join(data, 'chats'), { recursive: true })
      writeFileSync(join(data, 'chats', 'cht_zzzzzzzzzzzzzzzzzzzb.json'), '{}')
      const { code, out } = await run(args)
      expect(code).toBe(1)
      expect(out).toContain('app.db')
      expect(existsSync(join(data, 'app.db'))).toBe(false)
      expect(Object.keys(documentFiles(data))).toHaveLength(1)
    })
  }
})

describe('arguments', () => {
  for (const args of [['--fx'], ['--fix=yes'], ['-f'], ['--data-dir'], ['--data-dir='], ['data'], ['--fix', '--force']]) {
    test(`${args.join(' ')} is refused and nothing changes`, async () => {
      const { data, run } = await project()
      const files = documentFiles(data)
      const { code, out } = await run(args)
      expect(code).toBe(1)
      expect(out).toContain('usage')
      expect(documentFiles(data)).toEqual(files)
    })
  }
})

describe('bun scripts/check-data.ts', () => {
  const script = fileURLToPath(new URL('./check-data.ts', import.meta.url))
  const cli = (args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })

  test('ends with the code of the check', async () => {
    const { data } = await project('fixable')
    const report = cli(['--data-dir', data])
    expect(report.status).toBe(1)
    // Checked before the run with --fix: it must be looking at the temporary folder.
    expect(report.stdout).toContain(data)
    expect(cli(['--data-dir', data, '--fix']).status).toBe(0)
    expect(cli(['--data-dir', data]).status).toBe(0)
  })
})
