import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-50 bg-navy text-white border border-amber-400/50 rounded-lg px-4 py-3 shadow-lg flex items-center gap-3 text-xs"
    >
      <WifiOff className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
      <span className="font-medium leading-snug">
        You are offline — cached CRM views are visible. Changes will sync once internet reconnects.
      </span>
    </div>
  );
}
