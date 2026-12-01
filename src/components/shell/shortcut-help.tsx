// The list of shortcuts, opened with mod+/ (DESIGN 3.4).
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { LOCAL_KEYS, shortcutHint, SHORTCUTS } from './shortcuts'

type ShortcutHelpProps = { open: boolean; mac: boolean; onClose: () => void }

export function ShortcutHelp({ open, mac, onClose }: ShortcutHelpProps) {
  return (
    <Dialog open={open} title="Keyboard shortcuts" onClose={onClose}>
      <table className="shortcut-help">
        <tbody>
          {[...Object.values(SHORTCUTS), ...LOCAL_KEYS].map((shortcut) => (
            <tr key={shortcut.name}>
              <th scope="row">{shortcut.name}</th>
              <td>
                <kbd>{shortcutHint(shortcut, mac)}</kbd>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="dialog__actions">
        <Button data-autofocus onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  )
}
