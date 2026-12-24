import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { ThemeProvider } from './components/ThemeProvider';
import { queryClient } from './lib/queryClient';
import './index.css';

// Impression directe (Ctrl+P) : les règles CSS d'impression dépendent de la classe printing-<type> du <body>,
// posée normalement par les boutons « Imprimer ». Sans bouton, on la déduit du conteneur présent sur la page.
const PRINT_TYPES = ['invoice', 'quote', 'order', 'ticket'] as const;
window.addEventListener('beforeprint', () => {
  if (document.body.className.includes('printing-')) return;
  const type = PRINT_TYPES.find((t) => document.getElementById(`print-${t}`));
  if (type) document.body.classList.add(`printing-${type}`);
});
window.addEventListener('afterprint', () => {
  document.body.classList.remove(...PRINT_TYPES.map((t) => `printing-${t}`));
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider defaultTheme="light" storageKey="pgstock-theme">
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
