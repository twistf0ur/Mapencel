import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  inline?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ inline = false }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  if (inline) {
    return (
      <div
        title="Offline Mode — All drawings and exports stay saved locally"
        className="flex items-center gap-1.5 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 px-2 py-1 text-[11px] font-medium text-[#FCD34D] whitespace-nowrap shrink-0"
      >
        <WifiOff className="w-3 h-3 text-[#F59E0B]" />
        <span className="hidden sm:inline">Offline</span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-lg bg-[var(--cd-surface)] border border-[#F59E0B]/60 px-3 py-1.5 text-xs font-medium text-[var(--cd-text)] shadow-xl pointer-events-none">
      <WifiOff className="w-3.5 h-3.5 text-[#F59E0B]" />
      <span>Offline Mode — Local storage active</span>
    </div>
  );
};
