import { AppShell } from './components/shell/app-shell'
import { ToastProvider } from './components/ui/toast'

// The provider order of DESIGN 7.1. Later steps add the user and the chat providers around the shell.
export function App() {
  return (
    <ToastProvider dismissLabel="Dismiss">
      <AppShell />
    </ToastProvider>
  )
}
