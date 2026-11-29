import type { InputHTMLAttributes } from 'react'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
}

/** A labelled input. Inputs use 16px text so iPhones do not zoom in when they get focus. */
export function Field({ label, hint, id, ...input }: FieldProps) {
  const inputId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <label className="field" htmlFor={inputId}>
      <span className="field-label">{label}</span>
      <input id={inputId} {...input} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}
