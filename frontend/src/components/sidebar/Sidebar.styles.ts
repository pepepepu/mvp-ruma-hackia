import { NavLink } from 'react-router-dom'
import styled from 'styled-components'
import { MOBILE, SIDEBAR as S, WIDTH_VAR } from './tokens'

const SHORT = '@media (max-height: 700px) and (min-width: 721px)'

export const Backdrop = styled.div`
  display: none;
  ${MOBILE} {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(8, 14, 15, 0.55);
    backdrop-filter: blur(3px);
    opacity: 0;
    visibility: hidden;
  }
`
export const Aside = styled.aside`
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 20;
  width: var(${WIDTH_VAR}, ${S.expanded}px);
  display: flex;
  flex-direction: column;
  padding: 22px 12px 14px;
  background: ${S.bg};
  color: ${S.text};
  border-right: 1px solid ${S.border};
  overflow: hidden;
  isolation: isolate;
  > *:not([data-glow]) { position: relative; z-index: 1; }
  ${MOBILE} {
    z-index: 41;
    width: ${S.mobile}px;
  }
`
export const Sweep = styled.div`
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    115deg,
    transparent 20%,
    rgba(143, 208, 200, 0.22) 38%,
    rgba(91, 178, 160, 0.16) 46%,
    rgba(240, 180, 90, 0.12) 54%,
    transparent 72%
  );
  background-size: 300% 100%;
  background-position: 100% 0;
`
export const Ambient = styled.div`
  position: absolute;
  inset: -20%;
  z-index: 0;
  pointer-events: none;
  opacity: 0;
  background:
    radial-gradient(40% 30% at 20% 10%, rgba(52, 140, 128, 0.35), transparent 70%),
    radial-gradient(35% 25% at 80% 60%, rgba(23, 107, 104, 0.3), transparent 70%),
    radial-gradient(30% 25% at 30% 95%, rgba(240, 180, 90, 0.1), transparent 70%);
  will-change: transform;
`
export const Brand = styled.div`
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 12px;
  margin-bottom: 18px;
  img { width: 96px; }
  ${SHORT} { margin-bottom: 6px; }
`
export const Monogram = styled.span`
  position: absolute;
  left: 10px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  overflow: hidden;
  opacity: 0;
  img { width: 100%; height: 100%; display: block; }
  pointer-events: none;
`
export const Nav = styled.nav`
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  ${SHORT} { mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent); padding-bottom: 20px; }
`
export const Section = styled.div`
  position: relative;
  height: 34px;
  margin-top: 12px;
  ${SHORT} { height: 26px; margin-top: 4px; }
  display: flex;
  align-items: center;
  padding: 0 12px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${S.muted};
  white-space: nowrap;
  i {
    position: absolute;
    left: 18px;
    width: 16px;
    top: 50%;
    height: 1px;
    background: ${S.border};
    opacity: 0;
  }
`
export const Indicator = styled.span`
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 44px;
  border-radius: 12px;
  background: linear-gradient(90deg, #275049, ${S.activeBg} 70%);
  box-shadow: inset 0 0 0 1px rgba(143, 208, 200, 0.14), 0 6px 18px rgba(0, 0, 0, 0.18);
  pointer-events: none;
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 12px;
    bottom: 12px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: ${S.accent};
    box-shadow: 0 0 8px rgba(143, 208, 200, 0.6);
  }
`
export const Item = styled(NavLink)`
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 44px;
  margin: 2px 0;
  padding: 0 12px;
  border-radius: 12px;
  color: ${S.text};
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.2s ease, background 0.2s ease;

  > svg { flex: none; }
  &:hover { background: rgba(255, 255, 255, 0.045); color: #eef4f2; }
  &.active { color: ${S.activeText}; background: none; }
  &:focus-visible { outline: 2px solid ${S.accent}; outline-offset: -2px; }

  &[data-tip='true']::after {
    content: attr(data-label);
    position: fixed;
    left: ${S.collapsed + 6}px;
    padding: 6px 10px;
    border-radius: 8px;
    background: #0d1314;
    color: #eef4f2;
    font-size: 12.5px;
    font-weight: 600;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
    opacity: 0;
    transform: translateX(-4px);
    transition: opacity 0.15s ease, transform 0.15s ease;
    pointer-events: none;
  }
  &[data-tip='true']:hover::after, &[data-tip='true']:focus-visible::after { opacity: 1; transform: none; }
`
export const Count = styled.span`
  margin-left: auto;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: rgba(240, 180, 90, 0.16);
  color: ${S.amber};
  font-size: 11.5px;
  font-weight: 700;
`
export const Dot = styled.span`
  position: absolute;
  top: 9px;
  left: 27px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${S.amber};
  box-shadow: 0 0 0 2px ${S.bg};
  opacity: 0;
`
export const Footer = styled.div`
  position: relative;
  height: 64px;
  padding: 14px 0 0 8px;
  margin-top: 8px;
  border-top: 1px solid ${S.border};
  white-space: nowrap;
`
export const FooterRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  height: 50px;
  padding-right: 44px;
`
export const Avatar = styled.b`
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b5f5a, #2a4643);
  color: #c9f0e7;
  font-size: 12.5px;
`
export const User = styled.div`
  min-width: 0;
  flex: 1;
  strong { display: block; font-size: 13px; color: #eef4f2; }
  small { display: block; font-size: 11.5px; color: ${S.muted}; }
`
export const CollapseButton = styled.button`
  position: absolute !important;
  right: 0;
  top: 22px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 9px;
  border: 1px solid ${S.border};
  background: ${S.surface};
  color: ${S.text};
  &:hover { border-color: ${S.accent}; color: #fff; }
`
export const ThemeRow = styled.button`
  position: relative;
  z-index: 1;
  display: flex !important;
  align-items: center;
  gap: 14px;
  width: 100%;
  height: 44px;
  margin: 6px 0 2px;
  padding: 0 12px !important;
  border: 0 !important;
  border-radius: 12px !important;
  background: transparent !important;
  color: ${S.text};
  font: 500 14px/1 inherit;
  white-space: nowrap;
  text-align: left;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
  &:hover { background: rgba(255, 255, 255, 0.045) !important; color: #eef4f2; }
  &:focus-visible { outline: 2px solid ${S.accent}; outline-offset: -2px; }
  .ico { position: relative; width: 20px; height: 20px; flex: none; }
  .ico svg { position: absolute; inset: 0; }
`
export const Switch = styled.span`
  margin-left: auto;
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  background: #2c3a3b;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  i {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #c3cecb;
  }
`
