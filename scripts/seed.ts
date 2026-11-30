// data:seed — puts the demo data into the data folder (DATA_DIR, by default data): the user Demo and, if that user
// has no chat, chats spread over the date groups of the sidebar with two of them pinned, some of them with
// messages. What is already there is skipped, so it may be run again, and while the server runs.
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../server/config'
import { createAnswering } from '../server/domain/answering'
import * as chats from '../server/domain/chats'
import type { ChatPorts } from '../server/domain/chats'
import { DomainError } from '../server/domain/errors'
import type { StoredMessage } from '../server/domain/ports'
import { createUser, listUsers } from '../server/domain/users'
import type { UserPorts } from '../server/domain/users'
import { createClock } from '../server/lib/clock'
import { createIds } from '../server/lib/ids'
import { createLog } from '../server/lib/log'
import { MissingDatabase, documentsFolder, openStores } from '../server/stores'

const DEMO_USER = 'Demo'

/** The demo chats by date group (DESIGN 3.1): how many calendar days ago each one was last active, and its title. */
const DEMO_CHATS: ReadonlyArray<readonly [days: number, title: string]> = [
  // Today
  [0, 'Plan a three-day trip to Jeju'],
  [0, 'Rewrite the release notes'],
  [0, 'Why is my SQL query slow?'],
  [0, '저녁 메뉴 추천'],
  [0, 'Names for a design system'],
  [0, 'Explain row value comparison'],
  [0, 'Draft an email to the landlord'],
  [0, 'A regular expression for dates'],
  [0, 'Stretching routine for desk work'],
  // Yesterday
  [1, 'Compare two laptop options'],
  [1, 'Summarize the meeting notes'],
  [1, '회의록 정리'],
  [1, 'Git rebase or merge?'],
  [1, 'A week of lunch boxes'],
  [1, 'Fix a flaky browser test'],
  [1, 'Gift ideas for a new colleague'],
  [1, 'Read a stack trace'],
  [1, 'Budget for a home office'],
  // Previous 7 days
  [2, 'Learn the basics of sourdough'],
  [2, 'Checklist before a deploy'],
  [3, 'How do WAL files work?'],
  [3, 'Books about city planning'],
  [4, 'Polish a short introduction'],
  [4, '주말 등산 코스'],
  [5, 'Keyboard shortcuts worth learning'],
  [5, 'Plan the garden for spring'],
  [6, 'Questions for a code review'],
  // Previous 30 days
  [9, 'Move a project to TypeScript'],
  [11, 'Practice for a presentation'],
  [13, 'An accessible color palette'],
  [15, 'Reply to a difficult message'],
  [18, '이사 준비 목록'],
  [20, 'Set up a backup routine'],
  [23, 'What to cook with leftover rice'],
  [25, 'Outline a blog post'],
  [28, 'Understand cursor pagination'],
  // Older
  [33, 'Ideas for a rainy weekend'],
  [41, 'Choose a first road bike'],
  [55, 'Notes on error messages'],
  [68, '여행 경비 정산'],
  [90, 'A reading plan for the year'],
  [120, 'Rename files in bulk'],
  [150, 'Prepare for an interview'],
  [210, 'Care for a fern'],
  [300, 'My very first question'],
]

/** The two that are pinned: one of this week and one old enough to be on a later page of the list. */
const PINNED = ['Checklist before a deploy', 'A reading plan for the year']

/** What was said in some of the demo chats, as pairs of a question and its answer. */
const DEMO_MESSAGES: Record<string, ReadonlyArray<readonly [question: string, answer: string]>> = {
  'Plan a three-day trip to Jeju': [
    [
      'Plan a three-day trip to Jeju',
      '## Three days on Jeju\n\n1. **East**: Seongsan Ilchulbong at sunrise, then the coast road.\n2. **South**: waterfalls and the market in Seogwipo.\n3. **West**: a slow beach day before the flight.\n\n| Day | Base | Travel |\n| --- | ---- | ------ |\n| 1 | Seongsan | 1 hour |\n| 2 | Seogwipo | 1 hour |\n| 3 | Hallim | 40 minutes |',
    ],
    ['What should I pack?', '- A light rain jacket\n- Shoes for walking on rock\n- A charger for the car'],
  ],
  'Rewrite the release notes': [
    ['Make these notes shorter: we fixed sign-in and made search faster.', '**Fixed** sign-in. **Faster** search.'],
  ],
  'Why is my SQL query slow?': [
    [
      'Why is my SQL query slow?',
      'It often reads more rows than it returns. Ask the database for its plan:\n\n```sql\nEXPLAIN QUERY PLAN SELECT * FROM chats WHERE user_id = ?;\n```\n\nSee the [SQLite documentation](https://www.sqlite.org/eqp.html).',
    ],
  ],
  'Checklist before a deploy': [
    ['Give me a checklist before a deploy.', '1. The tests pass.\n2. The migration can be undone.\n3. Someone knows how to roll back.'],
  ],
}

/** Writes the messages of a demo chat as of the chat's time, the document first and then the summary (DESIGN 5.4). */
async function seedMessages({ chats, docs, ids }: ChatPorts, userId: string, chatId: string, title: string, time: number) {
  const createdAt = new Date(time).toISOString()
  const messages = (DEMO_MESSAGES[title] ?? []).flatMap(([question, answer], i): StoredMessage[] => [
    { id: ids.create('msg'), role: 'user', content: question, status: 'completed', createdAt, clientMessageId: `seed-message-${i}` },
    { id: ids.create('msg'), role: 'assistant', content: answer, status: 'completed', createdAt, responseId: ids.create('rsp') },
  ])
  if (messages.length === 0) return
  await docs.append(chatId, userId, messages, 0)
  await chats.writeSummary(chatId, { updatedAt: time, messageCount: messages.length, autoTitle: null })
}

/**
 * A time that many local calendar days ago. Today's are spread between midnight and now, so that they stay today
 * even just after midnight; the others are in the daytime, a different hour for each chat of a day.
 */
function timeOf(now: number, days: number, index: number, ofDay: number): number {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (days === 0) return midnight + Math.floor(((now - midnight) * (ofDay - index)) / (ofDay + 1))
  const day = new Date(midnight)
  day.setDate(day.getDate() - days)
  return day.setHours(18 - index, 0, 0, 0)
}

/** Makes the demo chats of the user, unless the user has a chat already. */
async function seedChats(ports: ChatPorts, userId: string, now: number, write: (line: string) => void) {
  const recent = await chats.list(ports, userId, { limit: 1, cursor: null })
  if (recent.chats.length > 0 || (await chats.pinned(ports, userId)).chats.length > 0) {
    write(`the user ${DEMO_USER} has chats already`)
    return
  }
  const pins: string[] = []
  for (const [at, [days, title]] of DEMO_CHATS.entries()) {
    const sameDay = DEMO_CHATS.filter(([other]) => other === days).length
    const index = DEMO_CHATS.slice(0, at).filter(([other]) => other === days).length
    const time = timeOf(now, days, index, sameDay)
    const chat = await chats.create({ ...ports, clock: { now: () => time } }, userId, title)
    await seedMessages(ports, userId, chat.id, title, time)
    if (PINNED.includes(title)) pins.push(chat.id)
  }
  // One second apart, so that their order in the pinned group is settled.
  for (const [i, chatId] of pins.entries()) {
    const clock = { now: () => now - (pins.length - i) * 1000 }
    await chats.setPinned({ ...ports, clock }, userId, chatId, true)
  }
  write(`made ${DEMO_CHATS.length} chats, ${pins.length} of them pinned`)
}

/** The demo user, made if it is not there. The name is the same user in any case of its letters (ADR-022). */
async function demoUser(ports: UserPorts, write: (line: string) => void): Promise<string> {
  try {
    const user = await createUser(ports, DEMO_USER)
    write(`made the user ${DEMO_USER}`)
    return user.id
  } catch (error) {
    if (!(error instanceof DomainError && error.code === 'name_taken')) throw error
    const existing = (await listUsers(ports)).find((user) => user.displayName.toLowerCase() === DEMO_USER.toLowerCase())
    if (!existing) throw error
    write(`the user ${DEMO_USER} is already there`)
    return existing.id
  }
}

/** The exit code. */
export async function seed(options: {
  /** The project folder: a relative DATA_DIR starts here. */
  root: string
  env: Record<string, string | undefined>
  write: (line: string) => void
  /** Epoch milliseconds: the demo chats lie before this time. */
  now?: () => number
}): Promise<number> {
  const { root, env, write, now = Date.now } = options
  const dataDir = resolve(root, loadConfig(env).dataDir)
  mkdirSync(dataDir, { recursive: true })

  const log = createLog({ write })
  // prepare: false leaves the documents folder alone, where a running server may be writing a temporary file.
  const stores = await openStores(dataDir, { log, prepare: false }).catch((error: unknown) => {
    if (error instanceof MissingDatabase) return error
    throw error
  })
  if (stores instanceof MissingDatabase) {
    write(`[fail] data:seed: ${stores.message}`)
    return 1
  }
  try {
    // prepare: false does not make the folder either.
    mkdirSync(documentsFolder(dataDir), { recursive: true })
    const clock = createClock()
    const ids = createIds()
    const userId = await demoUser({ users: stores.users, clock, ids }, write)
    const ports = { chats: stores.chats, docs: stores.docs, clock, ids, log, answering: createAnswering() }
    await seedChats(ports, userId, now(), write)
    write(`[ok] data:seed: ${dataDir}`)
    return 0
  } finally {
    stores.close()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await seed({
    root: fileURLToPath(new URL('..', import.meta.url)),
    env: process.env,
    write: (line) => void process.stdout.write(`${line}\n`),
  })
}
