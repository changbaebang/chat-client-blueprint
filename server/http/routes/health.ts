// The operations endpoints (docs/API.md section 8). Neither needs a user.
import type { HealthBody, ReadyBody } from '../../../shared/contract'
import { DomainError } from '../../domain/errors'
import { sendJson } from '../body'
import type { Route } from '../router'

/** ready resolves to false, or fails, when the server cannot do its work. */
export function healthRoutes(deps: { ready: () => Promise<boolean> }): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/health',
      handle: ({ res }) => sendJson(res, 200, { status: 'ok' } satisfies HealthBody),
    },
    {
      method: 'GET',
      path: '/api/ready',
      async handle({ res }) {
        const ready = await deps.ready().catch(() => false)
        if (!ready) throw new DomainError('not_ready', 'The server is not ready')
        sendJson(res, 200, { status: 'ready' } satisfies ReadyBody)
      },
    },
  ]
}
