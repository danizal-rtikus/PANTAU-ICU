import './awal';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import './gaya.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { GalatPermintaan } from './api';
import { PenyediaSesi } from './sesi';

const klien = new QueryClient({ defaultOptions: { queries: {
      staleTime: 30_000,
      // Penolakan 4xx tidak diulang supaya tidak tercatat berkali-kali di log audit.
      retry: (n, e) => n < 1 && !(e instanceof GalatPermintaan && e.status >= 400 && e.status < 500),
    } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={klien}>
      <BrowserRouter>
        <PenyediaSesi>
          <App />
        </PenyediaSesi>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
