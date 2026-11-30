// What the mock says: a few Markdown answers with headings, lists, tables, code and links, cut into pieces.

const ANSWERS = [
  `## A plan in three steps

Here is a way to approach it. Start small, check the result, then widen.

1. Write down what **done** looks like.
2. Pick the part you know least about and try it first.
3. Keep notes on what surprised you.

| Step | Time | Risk |
| ---- | ---- | ---- |
| Outline | 20 minutes | low |
| First try | 2 hours | medium |
| Review | 30 minutes | low |

If one step takes much longer than this, stop and look at why before going on.`,
  `## Short answer

Yes, and the *shape* of the data decides how well it goes.

- Read the values in the order you will show them.
- Remember the last one you saw.
- Ask for the ones after it.

\`\`\`sql
SELECT id, updated_at
FROM chats
WHERE (updated_at, id) < (?, ?)
ORDER BY updated_at DESC, id DESC
LIMIT 20;
\`\`\`

The [SQLite documentation](https://www.sqlite.org/rowvalue.html) explains row values in more detail.`,
  `## Things to compare

Both choices work. They differ in what they make easy.

| Question | First | Second |
| -------- | ----- | ------ |
| Setup | quick | slower |
| Changes later | harder | easier |
| Cost | low | medium |

### What I would do

- Take the first if you need it this week.
- Take the second if you expect to change it often.

Either way, write the reason down so that you can revisit it.`,
  `## An example

A small function is easier to check than a large one:

\`\`\`ts
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
\`\`\`

1. It has one job.
2. Its inputs say what it needs.
3. A test fits in three lines.

See [MDN on Math](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math) for the functions it uses. Use \`clamp\` wherever a value must stay in range.`,
]

const MORE = [
  'Take it one part at a time, and check each part before you add the next one to it.',
  'When something is unclear, write the question down first and look for the smallest way to answer it.',
  '- Keep the change small.\n- Say what you expect before you run it.\n- Compare, then decide.',
  'A note for later helps more than a perfect memory, because it is still there when you come back.',
]

/** About this many pieces make a long answer. */
const LONG_PIECES = 300

/** The text in pieces of one to three words, which put together are the text again. */
export function cut(text: string, random: () => number): string[] {
  const words = text.match(/\s*\S+\s*|\s+/g) ?? []
  const pieces: string[] = []
  for (let at = 0; at < words.length; ) {
    const size = 1 + Math.floor(random() * 3)
    pieces.push(words.slice(at, at + size).join(''))
    at += size
  }
  return pieces
}

const pick = (list: readonly string[], random: () => number) => list[Math.floor(random() * list.length)] as string

export function answerPieces(random: () => number, long: boolean): string[] {
  const pieces = cut(pick(ANSWERS, random), random)
  while (long && pieces.length < LONG_PIECES) pieces.push(...cut(`\n\n${pick(MORE, random)}`, random))
  return pieces
}
