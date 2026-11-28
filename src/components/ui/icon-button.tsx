import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { focusClicked } from './focus'

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'aria-label'> & {
  /** The accessible name. The icon itself says nothing to a screen reader. */
  label: string
  children: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function IconButton({ label, type = 'button', onClick, ...props }: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className="icon-button"
      aria-label={label}
      onClick={(event) => {
        focusClicked(event)
        onClick?.(event)
      }}
    />
  )
}
