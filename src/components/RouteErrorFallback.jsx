import { useEffect, useMemo } from 'react';
import { useRouteError } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import ReloadOutlined from '@ant-design/icons/ReloadOutlined';

import AppButton from 'components/common/AppButton';
import { getCardSurfaceSx } from 'utils/themeSurface';

const CHUNK_RELOAD_KEY = 'rehmat_chunk_reload_ts';

export const isChunkLoadError = (err) => {
  const msg = String(err?.message || err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('Loading chunk')
  );
};

export const reloadClearingCaches = async () => {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  if (isOnline) {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cache clear error
    }
  }
  window.location.reload();
};

/**
 * Branded Route Error Boundary with automatic 1-time cache purge & reload when online and a new deployment
 * invalidates stale dynamic chunk hashes. Preserves Service Worker offline cache when offline.
 */
export default function RouteErrorFallback() {
  const error = useRouteError();
  const theme = useTheme();
  const chunkError = useMemo(() => isChunkLoadError(error), [error]);

  useEffect(() => {
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    if (!chunkError || !isOnline) return;
    try {
      const lastTry = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
      if (Date.now() - lastTry > 15000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        reloadClearingCaches();
      }
    } catch {
      reloadClearingCaches();
    }
  }, [chunkError]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 3,
        bgcolor: 'background.default'
      }}
    >
      <Paper
        elevation={0}
        sx={{
          ...getCardSurfaceSx(theme),
          maxWidth: 440,
          width: '100%',
          p: 3.5,
          textAlign: 'center'
        }}
      >
        <Typography variant="h4" fontWeight={700} color="text.primary" gutterBottom>
          {chunkError ? 'Updating Application...' : 'Something went wrong'}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          {chunkError
            ? 'A newer version of Rehmat Lawn Mowers was published. Click below to load the latest files cleanly.'
            : String(error?.message || 'Unable to load this screen cleanly. Please refresh to continue.')}
        </Typography>
        <AppButton intent="primary" startIcon={<ReloadOutlined />} onClick={reloadClearingCaches} fullWidth>
          Reload Latest Version
        </AppButton>
      </Paper>
    </Box>
  );
}
