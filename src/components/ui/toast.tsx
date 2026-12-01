import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { returnFocus } from './focus'
import { IconButton } from './icon-button'
import { CloseIcon } from './icons'

/** detail is shown small under the message. */
type ToastInput = { message: string; detail?: string; tone?: 'info' | 'error' }
type Toast = ToastInput & { id: number }

const SHOW_MS = 6000

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null)

export function ToastProvider({ dismissLabel, children }: { dismissLabel: string; children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const lastId = useRef(0)
  const show = useCallback((toast: ToastInput) => {
    const id = ++lastId.current
    setToasts((list) => [...list, { ...toast, id }])
  }, [])
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])

  return (
    <ToastContext value={show}>
      {children}
      {/* The region is always there, so a screen reader hears what is added to it. */}
      <div className="toast-stack" role="status">
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} dismissLabel={dismissLabel} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext>
  )
}

function ToastView({ toast, dismissLabel, onDismiss }: { toast: Toast; dismissLabel: string; onDismiss: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // It does not leave while the pointer or the focus is on it.
  const [held, setHeld] = useState(false)

  useEffect(() => {
    if (held) return
    const timer = setTimeout(() => onDismiss(toast.id), SHOW_MS)
    return () => clearTimeout(timer)
  }, [held, toast.id, onDismiss])

  return (
    <div
      ref={ref}
      className="toast"
      data-tone={toast.tone ?? 'info'}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="wrap-anywhere">
        <p>{toast.message}</p>
        {toast.detail && <p className="failure-reference">{toast.detail}</p>}
      </div>
      <IconButton
        label={dismissLabel}
        onClick={() => {
          returnFocus(null, ref.current)
          onDismiss(toast.id)
        }}
      >
        <CloseIcon />
      </IconButton>
    </div>
  )
}

/** Returns the function that shows a toast. */
export function useToast(): (toast: ToastInput) => void {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast needs a ToastProvider above it.')
  return show
}
