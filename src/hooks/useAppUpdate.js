import { useState, useEffect, useCallback } from 'react';
import { isTauriApp } from 'utils/platform';

// Built-in build time timestamp injected at build time
const LOCAL_BUILD_TIME = typeof __APP_BUILD_TIME__ !== 'undefined' ? Number(__APP_BUILD_TIME__) : Date.now();

export function useAppUpdate() {
  const [hasUpdate, setHasUpdate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [remoteInfo, setRemoteInfo] = useState(null);

  const checkForUpdate = useCallback(async () => {
    if (typeof window === 'undefined') return;
    // Skip remote update check only in active local Vite development server
    if (import.meta.env.DEV) {
      return;
    }
    try {
      setChecking(true);
      const url = `https://rehmatlawnmowers.vercel.app/version.json?_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const remoteBuildTime = Number(data.buildTime);
        // If remote build is newer by at least 15 seconds
        if (remoteBuildTime && remoteBuildTime > LOCAL_BUILD_TIME + 15000) {
          setHasUpdate(true);
          setRemoteInfo(data);
        } else {
          setHasUpdate(false);
        }
      }
    } catch {
      // Offline or network error - silent
    } finally {
      setChecking(false);
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      window.location.reload();
      return;
    }
    setChecking(true);
    try {
      // 1. Tell Service Worker to check & activate new version (never destroy offline SW if offline)
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      // 2. Clear old browser caches to ensure 100% fresh assets before loading new build
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {}

    // 3. If running inside Tauri .exe, load the fresh Vercel build with Tauri mode intact.
    // If running in browser, perform a fresh reload.
    const isTauri = isTauriApp();
    if (isTauri) {
      const ts = Date.now();
      window.location.href = `https://rehmatlawnmowers.vercel.app/?platform=tauri&_v=${ts}`;
    } else {
      window.location.reload();
    }
  }, []);

  useEffect(() => {
    // Check 3 seconds after mount so startup is 100% instant
    const timer = setTimeout(() => {
      checkForUpdate();
    }, 3000);

    // Periodic check every 2 minutes
    const interval = setInterval(checkForUpdate, 120000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [checkForUpdate]);

  return {
    hasUpdate,
    checking,
    remoteInfo,
    checkForUpdate,
    applyUpdate
  };
}

