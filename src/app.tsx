import type { ReactNode } from 'react'
import { AppShell } from './components/shell/app-shell'
import { ToastProvider } from './components/ui/toast'
import { UserGate } from './components/user/user-gate'
import { ChatListProvider } from './state/chat-list'
import { ChatsProvider } from './state/chats'
import { UserProvider, useUser } from './state/user'

// The chats belong to a user: another user gets a new provider, with nothing of the one before (STATE-11, F-USER-3).
function ChatsOfUser({ children }: { children: ReactNode }) {
  const current = useUser()
  if (current.status !== 'chosen') return null
  return (
    <ChatListProvider key={current.user.id}>
      <ChatsProvider userId={current.user.id}>{children}</ChatsProvider>
    </ChatListProvider>
  )
}

// The provider order of DESIGN 7.1.
export function App() {
  return (
    <UserProvider>
      <ToastProvider dismissLabel="Dismiss">
        <UserGate>
          <ChatsOfUser>
            <AppShell />
          </ChatsOfUser>
        </UserGate>
      </ToastProvider>
    </UserProvider>
  )
}
