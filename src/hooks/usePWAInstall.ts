import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const INSTALLED_STORAGE_KEY = 'revinsure_crm_pwa_installed';

function detectStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { MSStream?: unknown };
  const ua = window.navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) && !win.MSStream;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    detectStandaloneDisplay()
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (detectStandaloneDisplay()) return true;
    try {
      return localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isIOS] = useState<boolean>(() => detectIOS());

  useEffect(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      const runningStandalone = detectStandaloneDisplay();
      setIsStandalone(runningStandalone);
      if (runningStandalone) {
        setIsInstalled(true);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Browser fired beforeinstallprompt, so the app is not currently installed on this browser profile
      setIsInstalled(false);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {
        // Ignore storage error
      }
    };

    standaloneQuery.addEventListener?.('change', handleDisplayChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      standaloneQuery.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === 'accepted') {
      setIsInstalled(true);
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {
        // Ignore storage error
      }
    }
    return outcome;
  }, [deferredPrompt]);

  return {
    canPromptNative: Boolean(deferredPrompt),
    isInstalled,
    isStandalone,
    isIOS,
    install,
  };
}
