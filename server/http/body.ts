// Reads a JSON request body of at most 64 KB and writes JSON responses (docs/API.md section 1).
import type { IncomingMessage, ServerResponse } from 'node:http'
import { LIMITS } from '../../shared/limits'
import { DomainError } from '../domain/errors'

/** The parsed body, or undefined when the request has none. */
export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const declared = Number(req.headers['content-length'] ?? 0)
  const chunked = req.headers['transfer-encoding'] !== undefined
  if (!chunked && declared === 0) return undefined

  const mediaType = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase()
  if (mediaType !== 'application/json') {
    req.resume()
    throw new DomainError('unsupported_media_type', 'The body must be application/json')
  }
  if (declared > LIMITS.BODY_MAX_BYTES) {
    req.resume()
    throw tooLarge()
  }

  const bytes = await collect(req)
  if (bytes.length === 0) return undefined
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    // The parser's own message quotes the body, so it is dropped here and reaches neither the response nor the log (HTTP-6).
    throw new DomainError('invalid_request', 'The body is not valid JSON')
  }
}

const tooLarge = () => new DomainError('body_too_large', 'The body is larger than 64 KB')

function collect(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= LIMITS.BODY_MAX_BYTES) {
        chunks.push(chunk)
        return
      }
      // The rest is read and thrown away, so the client can finish sending and read the answer.
      chunks.length = 0
      reject(tooLarge())
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
    // A client that leaves in the middle of its body ends neither with end nor, everywhere, with error.
    req.on('aborted', () => reject(new DomainError('invalid_request', 'The request was cut off')))
  })
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Length', Buffer.byteLength(text))
  res.end(text)
}
