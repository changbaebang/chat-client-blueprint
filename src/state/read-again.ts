import { ApiError } from '../api/client'

/**
 * A first read, tried once more when no answer came (DESIGN 3.3). An answer is not asked for again, failing or not.
 * Used for the current user and for the first read of the chat list.
 */
export async function readOnceMore<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (error instanceof ApiError) throw error
    return read()
  }
}
