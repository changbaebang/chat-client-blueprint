// Where a message is written (F-SEND-1, F-STOP-1). Works from its props only, so the home screen can use it too.
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { LIMITS } from '../../../shared/limits'
import { isComposing } from '../../lib/keys'
import { Button } from '../ui/button'

/** The share of the screen the input may take before it scrolls. */
const HEIGHT_SHARE = 0.4

type ComposerProps = {
  value: string
  onChange: (value: string) => void
  /** Called only with something to send and no answer under way. */
  onSend: () => void
  onStop: () => void
  answering: boolean
  stopping: boolean
  /** The text is on its way to a chat that is being made: it can be read but not changed or sent. */
  locked?: boolean
  ref?: Ref<{ focus: () => void }>
}

export function Composer({ value, onChange, onSend, onStop, answering, stopping, locked = false, ref }: ComposerProps) {
  const area = useRef<HTMLTextAreaElement>(null)
  const length = value.trim().length
  const over = length > LIMITS.INPUT_MAX
  const canSend = !answering && !locked && length > 0 && !over
  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus() }), [])

  // DESIGN 7.3, the input row: the height is set here, as high as the text, up to a share of the screen.
  const fit = () => {
    const field = area.current
    const screen = field?.closest<HTMLElement>('[data-screen]')
    if (!field) return
    field.style.height = 'auto'
    const wanted = field.scrollHeight + field.offsetHeight - field.clientHeight
    field.style.height = `${screen ? Math.min(wanted, Math.floor(screen.clientHeight * HEIGHT_SHARE)) : wanted}px`
  }
  useLayoutEffect(fit, [value])
  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const act = () => {
    // The button changes or turns off, so the input takes the focus (DESIGN 3.5).
    area.current?.focus()
    if (answering) onStop()
    else if (canSend) onSend()
  }

  return (
    <div className="composer">
      <div className="composer__row">
        <textarea
          ref={area}
          className="field composer__input"
          aria-label="Message"
          placeholder="Send a message"
          rows={1}
          value={value}
          readOnly={locked}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // The input method has these keys while it composes (COMP-8).
            if (isComposing(event.nativeEvent)) return
            if (event.key === 'Escape' && answering) {
              event.preventDefault()
              onStop()
            } else if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              if (canSend) onSend()
            }
          }}
        />
        <Button variant="primary" disabled={answering ? stopping : !canSend} onClick={act}>
          {answering ? 'Stop' : 'Send'}
        </Button>
      </div>
      {over && <p className="composer__count">{LIMITS.INPUT_MAX - length} characters left</p>}
    </div>
  )
}
