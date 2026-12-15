'use client'

import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  leadingIcon?: ReactNode
  wrapperClassName?: string
  toggleClassName?: string
}

export function PasswordInput({
  leadingIcon,
  wrapperClassName = 'password-field-wrap',
  toggleClassName,
  className,
  ...inputProps
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className={wrapperClassName}>
      {leadingIcon}
      <input
        {...inputProps}
        type={visible ? 'text' : 'password'}
        className={className}
      />
      <button
        type="button"
        className={`password-visibility-toggle${toggleClassName ? ` ${toggleClassName}` : ''}`}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? (
          <EyeOff aria-hidden="true" className="h-4 w-4" />
        ) : (
          <Eye aria-hidden="true" className="h-4 w-4" />
        )}
      </button>
    </div>
  )
}
