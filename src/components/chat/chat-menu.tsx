// The menu of one chat, in its row and in the header of its screen (F-LIST-5, F-RENAME-1, F-DELETE-1, F-PIN-1).
import { useState } from 'react'
import { ConfirmDialog } from '../ui/confirm-dialog'
import { MoreIcon } from '../ui/icons'
import { Menu } from '../ui/menu'

type ChatMenuProps = {
  /** Names the button and the menu. */
  label: string
  /** The chat's title as it is shown. */
  title: string
  pinned: boolean
  onRename: () => void
  onPin: (pinned: boolean) => void
  onDelete: () => void
}

export function ChatMenu({ label, title, pinned, onRename, onPin, onDelete }: ChatMenuProps) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Menu
        label={label}
        icon={<MoreIcon />}
        align="end"
        side="auto"
        items={[
          { id: 'rename', label: 'Rename', onSelect: onRename },
          { id: 'pin', label: pinned ? 'Unpin' : 'Pin', onSelect: () => onPin(!pinned) },
          { id: 'delete', label: 'Delete', danger: true, onSelect: () => setAsking(true) },
        ]}
      />
      <ConfirmDialog
        open={asking}
        title="Delete chat?"
        description={`“${title}” will be deleted. This cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          onDelete()
        }}
      />
    </>
  )
}
