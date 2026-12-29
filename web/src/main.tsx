import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import './styles.css';
import './i18n';
import { Shell } from './app/Shell';
import Cielo from './pages/Cielo';
import Entrada from './pages/Entrada';
import Reservar from './pages/Reservar';
import EnPlaytomic from './pages/EnPlaytomic';
import { ON_PLAYTOMIC } from './lib/bookOn';
import Confirmada from './pages/Confirmada';
import Bolea from './pages/Bolea';
import Galeria from './pages/Galeria';
import Liga from './pages/Liga';
import Eventos from './pages/Eventos';
import Shop from './pages/Shop';

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Cielo /> },
      { path: '/club', element: <Entrada /> },
      { path: '/reservar', element: ON_PLAYTOMIC ? <EnPlaytomic /> : <Reservar /> },
      { path: '/reservar/confirmada', element: <Confirmada /> },
      { path: '/restaurante', element: <Bolea /> },
      { path: '/galeria', element: <Galeria /> },
      { path: '/torneos', element: <Liga /> },
      { path: '/eventos', element: <Eventos /> },
      { path: '/shop', element: <Shop /> },
      { path: '*', element: <Entrada /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);

if (import.meta.env.DEV) void import('./app/store').then(({ useStore }) => { (window as unknown as { __lp: unknown }).__lp = useStore; });
