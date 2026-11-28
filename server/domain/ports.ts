// What domain and http need from outside, as types (DESIGN 9.2). plugin.ts and the tests assemble the real ones,
// and the type check there shows that server/lib fits them. The store ports come in step 06.

export type Clock = {
  /** Epoch milliseconds. */
  now(): number
}

/** usr, cht, msg and rsp are the contract's ids (docs/API.md section 1). req is the X-Request-Id of one request. */
export type IdPrefix = 'usr' | 'cht' | 'msg' | 'rsp' | 'req'

export type Ids = { create(prefix: IdPrefix): string }

export type LogFields = Record<string, unknown>

/** msg names the event, for example http.request (DESIGN 12). Fields never carry request bodies or message text (HTTP-6). */
export type Log = {
  debug(msg: string, fields?: LogFields): void
  info(msg: string, fields?: LogFields): void
  warn(msg: string, fields?: LogFields): void
  error(msg: string, fields?: LogFields): void
}
