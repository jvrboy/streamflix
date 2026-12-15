import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initInstall } from './lib/install';
import './fonts.css';
import './index.css';

initInstall();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// PWA: register the offline app shell in production builds only
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
