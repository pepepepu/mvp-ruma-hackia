import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import styled from 'styled-components'
import { fileSize } from '../../domain/format'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { t } from '../../theme/tokens'
import { Icon } from '../Icon'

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
  gap: 10px;
  min-height: ${(p) => (p.$compact ? '96px' : '240px')};
  padding: ${(p) => (p.$compact ? '18px' : '32px 20px')};
  text-align: center;
  border-radius: ${t.radius.card};
  background: ${(p) => (p.$over ? t.c.accentSoft : t.c.sunken)};
  outline: 1.5px dashed ${(p) => (p.$over ? t.c.accent : t.c.subtle)};
  outline-offset: -10px;
  color: ${t.c.text};
  cursor: pointer;
  transition: background 0.25s ease, outline-color 0.25s ease;
  &:hover { outline-color: ${t.c.text2}; }
  &:focus-visible { outline: 2px solid var(--focus); outline-offset: -10px; }
  .badge { display: grid; place-items: center; width: 64px; height: 64px; border-radius: ${t.radius.pill}; background: ${t.c.ink}; color: ${t.c.onInk}; }
  strong { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0; font-size: 13px; color: ${t.c.muted}; }
  kbd { font: 600 11.5px ${t.font}; padding: 2px 7px; border-radius: 999px; background: ${t.c.surface}; color: ${t.c.text2}; }
  u { text-underline-offset: 3px; color: ${t.c.text}; }
  @media (hover: none) { .paste, .drag { display: none; } }
`
const Picked = styled.li`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 12px 12px 14px;
  border-radius: 20px;
  background: ${t.c.sunken};
  .file { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: ${t.c.surface}; color: ${t.c.text}; flex: none; }
  .meta { min-width: 0; flex: 1; }
  .meta strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; color: ${t.c.text}; }
  .meta small, .meta .desc { display: block; color: ${t.c.muted}; font-size: 12.5px; }
  button { display: grid; place-items: center; width: 38px; height: 38px; border-radius: ${t.radius.pill}; background: ${t.c.surface}; color: ${t.c.muted}; transition: color 0.2s ease; }
  button:hover { color: ${t.c.danger}; }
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
              <span className="file"><Icon name="csv" size={22} /></span>
              <span className="meta">
                <strong>{file.name}</strong>
                {describe ? <span className="desc">{describe(file)}</span> : <small>{fileSize(file.size)}</small>}
              </span>
              <button type="button" aria-label={'Remover ' + file.name} onClick={() => onRemove(file)}>
                <Icon name="trash" size={17} />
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
          {!(compact || files.length > 0) && <span className="badge"><Icon name="upload" size={28} /></span>}
          <strong className="drag">{over ? 'Solte para anexar' : files.length ? 'Adicionar mais meses' : title}</strong>
          <p><span className="drag">ou </span><u>clique para escolher</u>{allowPaste && <span className="paste"> · ou cole com <kbd>Ctrl</kbd>+<kbd>V</kbd></span>}</p>
          {hint && !files.length && <p>{hint}</p>}
        </Zone>
      )}
    </div>
  )
}
