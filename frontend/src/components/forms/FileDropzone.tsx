import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { fileSize } from '../../domain/format'
import { Icon } from '../Icon'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'

export interface FileDropzoneProps {
  files: File[]
  onAdd: (files: File[]) => void
  onRemove: (file: File) => void
  accept?: string
  multiple?: boolean
  title?: string
  hint?: ReactNode
  allowPaste?: boolean
  describe?: (file: File) => ReactNode
  compact?: boolean
}

const Zone = styled.div<{ $over: boolean; $compact: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: ${(p) => (p.$compact ? '96px' : '210px')};
  padding: ${(p) => (p.$compact ? '16px' : '28px 20px')};
  text-align: center;
  border-radius: ${t.radius.md};
  border: 2px dashed color-mix(in srgb, ${t.color.primary} ${(p) => (p.$over ? '90%' : '40%')}, transparent);
  background: color-mix(in srgb, ${t.color.primary} ${(p) => (p.$over ? '10%' : '3%')}, transparent);
  color: ${t.color.primaryText};
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease;
  &:hover { border-color: color-mix(in srgb, ${t.color.primary} 70%, transparent); }
  &:focus-visible { outline: 3px solid ${t.color.focus}; outline-offset: 3px; }
  .badge { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 18px; background: color-mix(in srgb, ${t.color.primary} 12%, transparent); }
  strong { font-size: 15.5px; }
  p { margin: 0; font-size: 13px; opacity: 0.85; }
  kbd { font: 600 11.5px ${t.font}; padding: 2px 6px; border-radius: 6px; border: 1px solid currentColor; opacity: 0.8; }
  u { text-underline-offset: 3px; }
  @media (hover: none) { .paste, .drag { display: none; } }
`
const Picked = styled.li`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  border-radius: ${t.radius.md};
  border: 1px solid ${t.color.border};
  background: ${t.color.surfaceAlt};
  .file { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; background: ${t.color.primarySoft}; color: ${t.color.primaryText}; flex: none; }
  .meta { min-width: 0; flex: 1; }
  .meta strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: ${t.color.text}; }
  .meta small, .meta .desc { display: block; color: ${t.color.muted}; font-size: 12.5px; }
  button { display: grid; place-items: center; width: 38px; height: 38px; padding: 0; border-radius: 10px; color: ${t.color.muted}; }
  button:hover { color: ${t.color.danger}; border-color: ${t.color.danger}; }
`
const PickedList = styled.ul`
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
`
export function FileDropzone({ files, onAdd, onRemove, accept = '.csv', multiple = true, title = 'Arraste os arquivos aqui', hint, allowPaste = true, describe, compact }: FileDropzoneProps) {
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const take = (list: FileList | File[] | null | undefined) => {
    const arr = [...(list ?? [])]
    if (arr.length) onAdd(multiple ? arr : arr.slice(0, 1))
  }

  useEffect(() => {
    if (!allowPaste) return
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea')) return
      const pasted = e.clipboardData?.files
      const text = e.clipboardData?.getData('text/plain')
      if (pasted?.length) take(pasted)
      else if (text && text.includes('\n')) take([new File([text], 'colado.csv', { type: 'text/csv' })])
      else return
      e.preventDefault()
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const badge = root.current?.querySelector('.badge')
      if (badge) gsap.to(badge, { y: over ? -6 : 0, scale: over ? 1.08 : 1, duration: 0.35, ease: 'power2.out' })
    },
    { dependencies: [over], scope: root },
  )
  useGSAP(
    () => {
      const items = root.current?.querySelectorAll('[data-picked]')
      if (!items?.length || prefersReducedMotion()) return
      gsap.from(items[items.length - 1], { autoAlpha: 0, y: 8, duration: 0.35, ease: 'power2.out' })
    },
    { dependencies: [files.length], scope: root },
  )

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    take(e.dataTransfer.files)
  }

  const showZone = multiple || !files.length

  return (
    <div ref={root}>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { take(e.target.files); e.target.value = '' }} />
      {files.length > 0 && (
        <PickedList>
          {files.map((file) => (
            <Picked key={file.name + file.size + file.lastModified} data-picked>
              <span className="file"><Icon name="csv" size={24} weight="duotone" className="" /></span>
              <span className="meta">
                <strong>{file.name}</strong>
                {describe ? <span className="desc">{describe(file)}</span> : <small>{fileSize(file.size)}</small>}
              </span>
              <button type="button" aria-label={'Remover ' + file.name} onClick={() => onRemove(file)}>
                <Icon name="trash" size={18} className="" />
              </button>
            </Picked>
          ))}
        </PickedList>
      )}
      {showZone && (
        <Zone
          role="button"
          tabIndex={0}
          $over={over}
          $compact={!!compact || files.length > 0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          aria-label="Escolher arquivos"
        >
          {!(compact || files.length > 0) && <span className="badge"><Icon name="upload" size={30} weight="duotone" className="" /></span>}
          <strong className="drag">{over ? 'Solte para anexar' : files.length ? 'Adicionar mais meses' : title}</strong>
          <p><span className="drag">ou </span><u>clique para escolher</u>{allowPaste && <span className="paste"> · ou cole com <kbd>Ctrl</kbd>+<kbd>V</kbd></span>}</p>
          {hint && !files.length && <p>{hint}</p>}
        </Zone>
      )}
    </div>
  )
}
