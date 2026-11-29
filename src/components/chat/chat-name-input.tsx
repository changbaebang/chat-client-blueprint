// A title being changed in place (F-RENAME-1): Enter saves, Escape gives up, and so does leaving it empty or as it
// was. Moving on to something else saves.
import { useRef, useState } from 'react'
import { LIMITS } from '../../../shared/limits'
import { isComposing } from '../../lib/keys'

type ChatNameInputProps = {
  /** The title the chat has, "" for none. */
  initial: string
  /**
   * Called once, with the new title, cleaned as the server cleans it, or null when nothing is to change. byKey: a key
   * ended it, so the focus goes away with the field. Otherwise the user is already moving it somewhere else, and
   * while the field is losing it, it looks as if nothing had it.
   */
  onDone: (title: string | null, byKey: boolean) => void
}

export function ChatNameInput({ initial, onDone }: ChatNameInputProps) {
  const [value, setValue] = useState(initial)
  // Removing the field may blur it, after it has already said what it had to say.
  const done = useRef(false)
  const finish = (save: boolean, byKey: boolean) => {
    if (done.current) return
    done.current = true
    const title = value.trim().replace(/\s+/g, ' ')
    onDone(save && title !== '' && title !== initial ? title : null, byKey)
  }

  return (
    <input
      className="field chat-name"
      aria-label="Chat name"
      value={value}
      maxLength={LIMITS.TITLE_MAX}
      autoComplete="off"
      autoFocus
      onFocus={(event) => event.target.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true, false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        // The input method has these keys while it composes (COMP-8).
        if (isComposing(event.nativeEvent)) return
        event.preventDefault()
        event.stopPropagation()
        finish(event.key === 'Enter', true)
      }}
    />
  )
}
