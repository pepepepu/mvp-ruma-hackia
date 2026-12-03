import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { ACCENTS } from '../../theme/palette'
import { t } from '../../theme/tokens'
import { useAppearance } from '../../theme/useTheme'
import { Icon } from '../Icon'
import { VIEWS } from '../routes'
import { Button, IconTile, Popover } from '../ui'

const Body = styled.div`
  padding: 10px;
  .group { padding: 8px 10px 4px; font-size: 12px; font-weight: 500; color: ${t.c.muted}; }
  .link { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px; border-radius: 18px; text-align: left; transition: background 0.2s ease; }
  .link:hover, .link[aria-current='page'] { background: ${t.c.sunken}; }
  .link b { display: block; font-size: 14px; font-weight: 600; }
  .link small { display: block; font-size: 12px; color: ${t.c.muted}; }
  .link > svg { margin-left: auto; color: ${t.c.muted}; }
  hr { margin: 8px 10px; border: 0; border-top: 1px solid ${t.c.lineSoft}; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px; font-size: 14px; font-weight: 500; }
  .switch { position: relative; width: 46px; height: 28px; border-radius: ${t.radius.pill}; background: ${t.c.sunkenStrong}; transition: background 0.3s ease; }
  .switch[aria-checked='true'] { background: ${t.c.ink}; }
  .switch i { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: ${t.c.surface}; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }
  .swatches { display: flex; gap: 8px; }
  .swatch { position: relative; width: 30px; height: 30px; border-radius: 50%; }
  .swatch::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; box-shadow: inset 0 0 0 2px ${t.c.ink}; opacity: 0; transform: scale(0.8); transition: opacity 0.2s ease, transform 0.25s ease; }
  .swatch[aria-pressed='true']::after { opacity: 1; transform: scale(1); }
  .accent-name { padding: 0 10px 8px; font-size: 12px; color: ${t.c.muted}; }
`

/** Engrenagem do topo: telas de configuração (dados, parâmetros) e aparência (modo noite, acento). */
export function SettingsMenu() {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const sw = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { theme, accent, toggleTheme, setAccent } = useAppearance()
  const dark = theme === 'dark'

  useGSAP(
    () => {
      const knob = sw.current?.querySelector('i')
      if (!knob) return
      gsap.to(knob, { x: dark ? 18 : 0, duration: prefersReducedMotion() ? 0 : 0.4, ease: 'power3.inOut' })
    },
    { dependencies: [dark, open] },
  )

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <>
      <Button ref={anchor} variant={open ? 'solid' : 'outline'} icon="gear" aria-label="Ajustes" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={{ width: 48, height: 48 }} />
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} width={340}>
        <Body>
          <div className="group" data-pop-item>Configuração</div>
          {VIEWS.filter((v) => v.settings).map((v) => (
            <button key={v.path} type="button" className="link" data-pop-item aria-current={pathname === v.path ? 'page' : undefined} onClick={() => go(v.path)}>
              <IconTile icon={v.icon} size={40} round />
              <span>
                <b>{v.title}</b>
                <small>{v.path === '/dados' ? 'Importar meses da ANP e remover meses' : 'Limites, preço do barril e cálculo'}</small>
              </span>
              <Icon name="next" size={15} weight="bold" />
            </button>
          ))}
          <hr />
          <div className="group" data-pop-item>Aparência</div>
          <div className="row" data-pop-item>
            <span>Modo noite</span>
            <button ref={sw} type="button" role="switch" aria-checked={dark} aria-label="Modo noite" className="switch" onClick={() => toggleTheme(sw.current)}><i /></button>
          </div>
          <div className="row" data-pop-item>
            <span>Cor de destaque</span>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button key={a.id} type="button" className="swatch" aria-pressed={accent === a.id} aria-label={a.label} title={a.label} style={{ background: a.value }} onClick={() => setAccent(a.id)} />
              ))}
            </div>
          </div>
          <div className="accent-name">A cor de destaque marca só o que pede atenção: poços para investigar, quedas e perdas.</div>
        </Body>
      </Popover>
    </>
  )
}
