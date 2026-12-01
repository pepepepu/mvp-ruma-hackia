import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import styled from 'styled-components'
import logo from '../assets/ruma.png'
import { Sidebar } from './sidebar/Sidebar'
import { Icon } from './Icon'
import { FloatingDock } from './floating'
import { DataStatus } from './status/DataStatus'
import { MOBILE, SIDEBAR, WIDTH_VAR } from './sidebar/tokens'
import { useSidebar } from './sidebar/useSidebar'

const Main = styled.main`
  margin-left: var(${WIDTH_VAR}, ${SIDEBAR.expanded}px);
  ${MOBILE} { margin-left: 0; }
`
const MobileBar = styled.div`
  display: none;
  ${MOBILE} {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 56px;
    padding: 0 14px;
    background: #171e20;
    button { display: grid; place-items: center; padding: 6px; border: 0; background: none; color: #fff; }
    img { height: 22px; }
    .status { margin-left: auto; min-width: 0; display: flex; }
  }
`
export function Layout() {
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen, isMobile } = useSidebar()
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <>
      <Sidebar collapsed={collapsed} isMobile={isMobile} onToggleCollapsed={toggleCollapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <Main>
        <MobileBar className="mobileBar">
          <button type="button" aria-label="Abrir menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
            <Icon name="menu" size={22} className="" />
          </button>
          <img src={logo} alt="Ruma" />
          {isMobile && <span className="status"><DataStatus placement="inline" /></span>}
        </MobileBar>
        {!isMobile && <DataStatus />}
        <div id="screen">
          <Outlet />
        </div>
      </Main>
      <FloatingDock />
    </>
  )
}
