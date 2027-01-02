import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import './styles.css';
import './i18n';
import { Shell } from './app/Shell';
import Cielo from './pages/Cielo';
import Entrada from './pages/Entrada';
import Reservar from './pages/Reservar';
import Recepcion from './pages/Recepcion';
import Confirmada from './pages/Confirmada';
import PagoEjemplo from './pages/PagoEjemplo';
import Bolea from './pages/Bolea';
import Galeria from './pages/Galeria';
import Liga from './pages/Liga';
import Eventos from './pages/Eventos';
import Shop from './pages/Shop';

const router = createBrowserRouter([
  { path: '/recepcion', element: <Recepcion /> }, // staff only, not linked from the site
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Cielo /> },
      { path: '/club', element: <Entrada /> },
      { path: '/reservar', element: <Reservar /> },
      { path: '/reservar/confirmada', element: <Confirmada /> },
      { path: '/reservar/pago', element: <PagoEjemplo /> },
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
