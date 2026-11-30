// The directives a test writes into its message to steer the mock (REPLY-5). Only the mock knows them.

export type Directives = {
  long: boolean
  slow: boolean
  never: boolean
  echo: boolean
  failAfter: number | null
  /** The input without the directives, its ends trimmed. */
  text: string
}

const DIRECTIVE = /\[\[mock:(long|slow|never|echo|fail-after=(\d+))\]\]/g

export function readDirectives(input: string): Directives {
  const found = [...input.matchAll(DIRECTIVE)]
  const has = (name: string) => found.some((match) => match[1] === name)
  const failAfter = found.find((match) => match[2] !== undefined)?.[2]
  return {
    long: has('long'),
    slow: has('slow'),
    never: has('never'),
    echo: has('echo'),
    failAfter: failAfter === undefined ? null : Number(failAfter),
    text: input.replace(DIRECTIVE, '').trim(),
  }
}
