// The users endpoints (docs/API.md section 3). The list and the creation need no user; /me does (HTTP-3).
import type { UserBody, UserList } from '../../../shared/contract'
import { createUser, listUsers } from '../../domain/users'
import type { UserPorts } from '../../domain/users'
import { sendJson } from '../body'
import { requireUser } from '../guards'
import type { Route } from '../router'
import { readCreateUserInput } from '../validate'

export function userRoutes(ports: UserPorts): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/users',
      async handle({ res }) {
        sendJson(res, 200, { users: await listUsers(ports) } satisfies UserList)
      },
    },
    {
      method: 'POST',
      path: '/api/users',
      async handle({ res, body }) {
        const { displayName } = readCreateUserInput(body)
        sendJson(res, 201, { user: await createUser(ports, displayName) } satisfies UserBody)
      },
    },
    {
      method: 'GET',
      path: '/api/users/me',
      // The guard has already asked domain for the user (DESIGN 6.1).
      handle: ({ res, user }) => sendJson(res, 200, { user: requireUser(user) } satisfies UserBody),
    },
  ]
}
