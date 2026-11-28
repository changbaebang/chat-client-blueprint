import { AppShell } from './components/shell/app-shell'
import { ToastProvider } from './components/ui/toast'
import { UserGate } from './components/user/user-gate'
import { UserProvider } from './state/user'

// The provider order of DESIGN 7.1. Later steps add the chat providers, keyed by the user, around the shell.
export function App() {
  return (
    <UserProvider>
      <ToastProvider dismissLabel="Dismiss">
        <UserGate>
          <AppShell />
        </UserGate>
      </ToastProvider>
    </UserProvider>
  )
}
