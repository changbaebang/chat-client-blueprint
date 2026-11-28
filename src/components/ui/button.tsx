import type { ButtonHTMLAttributes, Ref } from 'react'
import { focusClicked } from './focus'

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  ref?: Ref<HTMLButtonElement>
}

export function Button({ variant = 'secondary', type = 'button', onClick, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className="button"
      data-variant={variant}
      onClick={(event) => {
        focusClicked(event)
        onClick?.(event)
      }}
    />
  )
}
