import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon, type IconName } from '../Icon'
import { ControlWrap, FieldRoot } from './Field.styles'

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode
  icon?: IconName
  hint?: ReactNode
  error?: ReactNode
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField({ label, icon, hint, error, className, ...input }, ref) {
  const id = useId()
  const control = (
    <ControlWrap $icon={!!icon} $invalid={!!error}>
      {icon && <span className="lead"><Icon name={icon} size={18} className="" /></span>}
      <input ref={ref} id={input.id ?? id} aria-invalid={!!error || undefined} {...input} />
    </ControlWrap>
  )
  if (!label && !hint && !error) return <span className={className} style={{ minWidth: 0 }}>{control}</span>
  return (
    <FieldRoot className={className} htmlFor={input.id ?? id}>
      {label && <span className="label">{label}</span>}
      {control}
      {error ? <span className="error">{error}</span> : hint && <span className="hint">{hint}</span>}
    </FieldRoot>
  )
})
