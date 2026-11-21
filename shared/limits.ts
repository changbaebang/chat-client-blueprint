// Limits shared by the server and the web (DESIGN 3.6). Both sides read the same values.
export const LIMITS = {
  /** Message input, in characters. */
  INPUT_MAX: 8_000,
  /** Chat title, in characters. */
  TITLE_MAX: 120,
  /** Title made from the first message, in characters. */
  AUTO_TITLE_MAX: 60,
  /** User display name, in characters. */
  DISPLAY_NAME_MAX: 40,
  /** Chat list page size when the client gives no limit. */
  PAGE_LIMIT_DEFAULT: 20,
  /** Largest chat list page size a client may ask for. */
  PAGE_LIMIT_MAX: 50,
  /** Pinned chats per user. */
  PIN_MAX: 20,
  /** Messages in one chat. Beyond this the server answers 413 chat_too_long. */
  CHAT_MESSAGES_MAX: 400,
  /** Request body, in bytes (64 KB). */
  BODY_MAX_BYTES: 65_536,
} as const
