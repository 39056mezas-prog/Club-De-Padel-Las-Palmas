import { useEffect, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Nav } from '../ui/Nav';
import { World } from './World';
import { useStore } from './store';
import { useTone } from './tone';
import { detectTier } from '../three/quality';

export function Shell() {
  const setTier = useStore((s) => s.setTier);
  const loc = useLocation();
  useTone(false);
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-still', loc.pathname.startsWith('/reservar')); }, [loc.pathname]);
  useEffect(() => setTier(detectTier()), [setTier]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-cream focus:px-4 focus:py-2 focus:text-ink">Saltar al contenido</a>
      <World />
      <Nav />
      {/* on the 3D pages the pointer goes through to the club; panels turn it back on */}
      <main id="main" className={`relative z-10 overflow-x-clip ${loc.pathname === '/reservar' ? 'pointer-events-none' : ''}`}>
        <Outlet />
      </main>
    </>
  );
}
