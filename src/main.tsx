import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';

const OperatorApp = lazy(() => import('./operator/OperatorApp'))
const operator = /^\/operator(?:\/kiosk)?\/?$/u.test(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {operator ? <Suspense fallback={<main>Loading operator sign-in…</main>}><OperatorApp /></Suspense> : <App />}
  </StrictMode>,
);

if (import.meta.env.PROD && !operator && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/offline.js').catch(() => undefined);
  }, { once: true });
}
