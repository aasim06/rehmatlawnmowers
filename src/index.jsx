import { createRoot } from 'react-dom/client';

// scroll bar
import 'simplebar-react/dist/simplebar.min.css';

// apex-chart
import 'assets/third-party/react-table.css';

import '@fontsource/public-sans/400.css';
import '@fontsource/public-sans/500.css';
import '@fontsource/public-sans/600.css';
import '@fontsource/public-sans/700.css';

// project imports
import App from './App';
import { ConfigProvider } from 'contexts/ConfigContext';
import { reloadClearingCaches } from 'components/RouteErrorFallback';

// Auto-recover silently if a new deployment replaced hashed JS chunks while tab was open
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const lastTry = Number(sessionStorage.getItem('rehmat_chunk_reload_ts') || 0);
    if (Date.now() - lastTry > 15000) {
      sessionStorage.setItem('rehmat_chunk_reload_ts', String(Date.now()));
      reloadClearingCaches();
    }
  } catch {
    reloadClearingCaches();
  }
});

const container = document.getElementById('root');
const root = createRoot(container);

// ==============================|| MAIN - REACT DOM RENDER ||============================== //

root.render(
  <ConfigProvider>
    <App />
  </ConfigProvider>
);
