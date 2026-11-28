// The named errors of the document store (STORE-3). Their messages name the chat, never what is in it (HTTP-6).
import type { StoreErrorName } from '../../domain/ports'

/** The document is not at the version the write was told it is. */
export class ConflictError extends Error {
  override readonly name = 'ConflictError' satisfies StoreErrorName
}

/** The chat would hold more messages than is allowed. */
export class ChatTooLong extends Error {
  override readonly name = 'ChatTooLong' satisfies StoreErrorName
}

/** The file does not hold a document this code can read. It is left as it is (DOC-6). */
export class CorruptDocument extends Error {
  override readonly name = 'CorruptDocument' satisfies StoreErrorName
}
