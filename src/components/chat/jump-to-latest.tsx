// Back to the end of the messages, where the list follows what arrives (F-SEND-4).
import { Button } from '../ui/button'

export function JumpToLatest({ onClick }: { onClick: () => void }) {
  return (
    <div className="jump-to-latest">
      <Button onClick={onClick}>Jump to latest</Button>
    </div>
  )
}
