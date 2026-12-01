import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Icon, type IconName } from '../Icon'
import { ControlWrap, FieldRoot } from './Field.styles'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label?: ReactNode
  icon?: IconName
  options: SelectOption[]
  hint?: ReactNode
}

export function SelectField({ label, icon, options, hint, className, ...select }: SelectFieldProps) {
  const id = useId()
  const control = (
    <ControlWrap $icon={!!icon} $invalid={false} $trailing>
      {icon && <span className="lead"><Icon name={icon} size={18} className="" /></span>}
      <select id={select.id ?? id} {...select}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <span className="trail"><Icon name="caretDown" size={14} weight="bold" className="" /></span>
    </ControlWrap>
  )
  if (!label && !hint) return <span className={className} style={{ minWidth: 0 }}>{control}</span>
  return (
    <FieldRoot className={className} htmlFor={select.id ?? id}>
      {label && <span className="label">{label}</span>}
      {control}
      {hint && <span className="hint">{hint}</span>}
    </FieldRoot>
  )
}
