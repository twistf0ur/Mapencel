import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  MonitorDown,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface DesktopAppModalProps {
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const WIN_EXE_COMMAND = 'npm install -D electron electron-builder && npm run desktop:win';

export const DesktopAppModal: React.FC<DesktopAppModalProps> = ({ onClose, onNotify }) => {
  const { isInstallable, isInstalled, isIOS, isDesktopShell, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [copiedCmd, setCopiedCmd] = useState(false);

  const isInsideIframe = useMemo(() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(WIN_EXE_COMMAND);
      setCopiedCmd(true);
      onNotify('Copied Windows .exe build command');
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      onNotify('Copy failed — select the command text manually.');
    }
  };

  const handleInstallClick = async () => {
    const accepted = await install();
    if (accepted) {
      onNotify('Animata installed as an offline desktop app!');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] rounded-xl book-folio-pages flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--cd-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <MonitorDown className="w-4 h-4 text-[var(--cd-accent)]" />
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--cd-text)]">
                Download for Offline Use &amp; Desktop (.exe)
              </h2>
              <p className="text-xs text-[var(--cd-text-muted)]">
                Install Animata on your computer or phone to draw and export with zero internet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Offline Capability Status */}
          <div className="rounded-xl border border-[var(--cd-border)] bg-[var(--cd-bg)]/50 p-3.5 flex items-start gap-3">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--cd-text)]">
                {isOnline
                  ? 'Offline Cache Active (Service Worker + IndexedDB)'
                  : 'Running Completely Offline'}
              </div>
              <p className="text-xs text-[var(--cd-text-muted)] leading-relaxed">
                Every brush stroke, layer, onion skin, audio lip-sync, IndexedDB project save, and
                Video / GIF / Sprite Sheet / PNG ZIP export runs locally on your device.
              </p>
            </div>
          </div>

          {/* Step 1: Standalone Tab notice if inside preview iframe */}
          {isInsideIframe && !isInstalled && (
            <div className="rounded-xl border border-[var(--cd-accent)]/45 bg-[var(--cd-accent)]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-[var(--cd-text)]">
                  Step 1: Open in a Full Browser Tab First
                </div>
                <p className="text-[11px] text-[var(--cd-text-muted)] leading-relaxed">
                  Browsers hide the offline Install button inside embedded preview frames. Open
                  Animata in its own tab to install it to your desktop or home screen.
                </p>
              </div>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '/'}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Open Full Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* 1. Browser / Standalone Offline App Install */}
          <div className="rounded-xl border border-[var(--cd-border)] bg-[var(--cd-surface-alt)]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xs font-bold text-[var(--cd-text)]">
                  Option A · Install Offline App (Windows, Mac, iOS &amp; Android)
                </h3>
                <p className="text-[11px] text-[var(--cd-text-muted)] mt-0.5">
                  Saves the entire studio to your device cache with a desktop or home-screen icon.
                </p>
              </div>
              <Laptop className="w-4 h-4 text-[var(--cd-secondary)] shrink-0" />
            </div>

            {isInstalled ? (
              <div className="px-3 py-2 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 text-xs font-medium text-[#10B981] flex items-center gap-2">
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isDesktopShell
                    ? 'Running inside Animata Desktop Shell'
                    : 'Already installed as a standalone offline app'}
                </span>
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install Animata for Offline Use</span>
              </button>
            ) : isIOS ? (
              <div className="p-3 rounded-lg bg-[var(--cd-bg)]/50 border border-[var(--cd-border)] text-xs text-[var(--cd-text)] leading-relaxed">
                On iPhone / iPad Safari: tap <strong>Share</strong> and choose{' '}
                <strong>Add to Home Screen</strong> to download Animata for offline use.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="p-3 rounded-lg bg-[var(--cd-bg)]/50 border border-[var(--cd-border)] space-y-1">
                  <div className="font-semibold text-[var(--cd-text)] flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
                    <span>Chrome / Edge (PC &amp; Mac)</span>
                  </div>
                  <p className="text-[var(--cd-text-muted)] leading-relaxed">
                    In the full browser tab, click the <strong>Install</strong> icon on the right of
                    the address bar, or open <strong>Menu (⋮) → Save &amp; Share → Install Animata</strong>.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[var(--cd-bg)]/50 border border-[var(--cd-border)] space-y-1">
                  <div className="font-semibold text-[var(--cd-text)] flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
                    <span>Android / iOS Phone</span>
                  </div>
                  <p className="text-[var(--cd-text-muted)] leading-relaxed">
                    In Chrome (Android) tap <strong>Menu (⋮) → Install app</strong>. In Safari (iOS)
                    tap <strong>Share → Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 2. Windows .exe Electron Package */}
          <div className="rounded-xl border border-[var(--cd-border)] bg-[var(--cd-surface-alt)]/70 p-4 space-y-3">
            <div>
              <h3 className="font-display text-xs font-bold text-[var(--cd-text)]">
                Option B · Build Windows .exe Installer &amp; Portable Binary
              </h3>
              <p className="text-[11px] text-[var(--cd-text-muted)] mt-0.5 leading-relaxed">
                If you have the project source folder on Windows, run this command to package{' '}
                <code className="text-[var(--cd-text)]">Animata-1.0.0-x64.exe</code> and{' '}
                <code className="text-[var(--cd-text)]">Animata-Portable-1.0.0.exe</code> inside{' '}
                <code className="text-[var(--cd-text)]">release/</code>:
              </p>
            </div>

            <div className="flex items-center gap-2 bg-[var(--cd-bg)]/60 border border-[var(--cd-border)] rounded-lg px-3 py-2">
              <code className="text-[11px] font-mono text-[var(--cd-text)] flex-1 overflow-x-auto whitespace-nowrap">
                {WIN_EXE_COMMAND}
              </code>
              <button
                type="button"
                onClick={handleCopyCommand}
                title="Copy build command"
                className="p-1.5 rounded bg-[var(--cd-surface)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-[var(--cd-text)] shrink-0"
              >
                {copiedCmd ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
