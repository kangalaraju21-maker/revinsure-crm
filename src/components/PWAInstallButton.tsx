import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card' | 'sidebar';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { canPromptNative, isInstalled, isStandalone, isIOS, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Never show an install prompt once running inside the installed standalone CRM app
  if (isStandalone) return null;

  const crmAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/crm`
      : 'https://www.revinsure.co.in/crm';

  const handleInstallClick = async () => {
    if (canPromptNative) {
      const outcome = await install();
      if (outcome === 'accepted') return;
    }
    setShowGuideModal(true);
  };

  const handleCopyCrmUrl = async () => {
    try {
      await navigator.clipboard.writeText(crmAppUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md border border-emerald-600/35 bg-emerald-600/10 text-emerald-800 hover:bg-emerald-600/15 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>
            {isInstalled
              ? 'Open / Re-install CRM App'
              : 'Install CRM App (Advisor Only)'}
          </span>
        </button>
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          title="Install Advisor CRM App"
          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-500 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Install CRM App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          aria-label="Install Advisor CRM App"
          title="Install ONLY the Advisor CRM as a standalone Mobile / Desktop App"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="sm:hidden">Install App</span>
          <span className="hidden sm:inline">
            {isInstalled ? 'Install / Open CRM App' : 'Install CRM App'}
          </span>
        </button>
      )}

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="crm-pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4"
        >
          <div className="bg-card text-foreground border border-border rounded-xl max-w-md w-full p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Standalone Advisor App
                </p>
                <h2
                  id="crm-pwa-install-title"
                  className="font-heading text-lg text-foreground mt-0.5"
                >
                  Install Revinsure Advisor CRM
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              This installs <strong className="text-foreground">ONLY the Advisor CRM</strong>{' '}
              (<span className="font-mono text-foreground">RevinsureCRM</span>) on your
              phone or computer home screen. Opening the app launches directly into the
              CRM workspace without the public website.
            </p>

            {/* Direct CRM App URL copy box */}
            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
              <div className="text-[11px] font-semibold text-foreground">
                Direct Advisor CRM App Link
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={crmAppUrl}
                  aria-label="Direct Advisor CRM App URL"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-background border border-border rounded"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyCrmUrl()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-navy text-white hover:opacity-95 cursor-pointer shrink-0"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isIOS ? (
              <div className="rounded-lg border border-border p-3.5 space-y-2 text-xs">
                <div className="font-bold text-foreground flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>iPhone / iPad (Safari) Steps</span>
                </div>
                <ol className="space-y-1.5 text-muted-foreground list-decimal pl-4">
                  <li>
                    Open <span className="font-mono text-foreground">/crm</span> in{' '}
                    <strong className="text-foreground">Safari</strong>.
                  </li>
                  <li className="flex items-center gap-1 flex-wrap">
                    <span>Tap the</span>
                    <Share className="w-3.5 h-3.5 text-primary inline" aria-hidden="true" />
                    <strong className="text-foreground">Share</strong>
                    <span>button at the bottom bar.</span>
                  </li>
                  <li className="flex items-center gap-1 flex-wrap">
                    <span>Tap</span>
                    <PlusSquare className="w-3.5 h-3.5 text-primary inline" aria-hidden="true" />
                    <strong className="text-foreground">Add to Home Screen</strong>
                    <span>then tap</span>
                    <strong className="text-foreground">Add</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg border border-border p-3 space-y-1">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>Android (Chrome)</span>
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    Open <span className="font-mono text-foreground">{crmAppUrl}</span> in
                    Chrome, tap the <strong className="text-foreground">⋮ menu</strong> at top
                    right, and choose <strong className="text-foreground">Install app</strong> or{' '}
                    <strong className="text-foreground">Add to Home screen</strong>.
                  </p>
                </div>

                <div className="rounded-lg border border-border p-3 space-y-1">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <Monitor className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>Windows / Mac (Chrome or Edge)</span>
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    Open <span className="font-mono text-foreground">{crmAppUrl}</span> in a
                    normal browser tab and click the{' '}
                    <strong className="text-foreground">Install icon</strong> in the top-right
                    address bar (or Browser Menu → Cast, save, and share →{' '}
                    <strong className="text-foreground">Install page as app</strong>).
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-navy text-white hover:opacity-95 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
