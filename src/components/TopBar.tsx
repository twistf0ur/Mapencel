import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  Grid3X3,
  HardDriveDownload,
  Layers,
  Layers2,
  Maximize2,
  Monitor,
  MonitorDown,
  Palette,
  Redo2,
  Scan,
  Shield,
  ShieldCheck,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ArtThemeId,
  FontMoodId,
  WorkbenchTexture,
  WorkspaceLayout,
} from '../types/animation';
import {
  ART_THEMES,
  FONT_MOODS,
  WORKBENCH_TEXTURES,
} from '../utils/themes';
import { OfflineIndicator } from './OfflineIndicator';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  onOpenProjects: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  loop: boolean;
  onToggleLoop: () => void;
  fps: number;
  onChangeFps: (fps: number) => void;
  currentFrameIndex: number;
  totalFrames: number;
  onStepFrame: (delta: number) => void;
  onionSkinEnabled: boolean;
  onToggleOnionSkin: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showSafeZones: boolean;
  onToggleSafeZones: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onFitZoom: () => void;
  layout: WorkspaceLayout;
  onChangeLayout: (layout: WorkspaceLayout) => void;
  artTheme: ArtThemeId;
  onChangeArtTheme: (id: ArtThemeId) => void;
  fontMood: FontMoodId;
  onChangeFontMood: (id: FontMoodId) => void;
  workbenchTexture: WorkbenchTexture;
  onChangeWorkbenchTexture: (texture: WorkbenchTexture) => void;
  focusInspectorOpen?: boolean;
  onToggleFocusInspector?: () => void;
  onOpenSheets: () => void;
  onOpenExport: () => void;
  onOpenDesktopApp?: () => void;
  onGoHome?: () => void;
  saveStatus: 'saved' | 'saving';
  storageScope?: 'browser' | 'device-only';
  deviceDirty?: boolean;
  onSaveToPersonalDevice?: () => void;
  onToggleStorageScope?: () => void;
}

const LAYOUT_OPTIONS: {
  id: WorkspaceLayout;
  label: string;
  desc: string;
}[] = [
  {
    id: 'studio',
    label: 'Classic Studio',
    desc: 'Tools left, inspector right, bottom filmstrip',
  },
  {
    id: 'storyboard',
    label: 'Storyboard Grid',
    desc: 'Multi-column frame sheet docked on the right',
  },
  {
    id: 'focus',
    label: 'Focus Light-Table',
    desc: 'Maximized canvas with slim tool rail & compact strip',
  },
  {
    id: 'mirrored',
    label: 'Left-Handed',
    desc: 'Tools on the right, inspector on the left',
  },
];

const LayoutMiniIcon: React.FC<{ id: WorkspaceLayout; active: boolean }> = ({ id, active }) => {
  const accent = active ? 'var(--cd-accent)' : 'var(--cd-text-faint)';
  const block = active ? 'var(--cd-border-strong)' : 'var(--cd-surface-hover)';

  if (id === 'studio') {
    return (
      <svg
        width="36"
        height="24"
        viewBox="0 0 36 24"
        className="shrink-0 rounded border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]"
      >
        <rect x="2" y="2" width="6" height="13" rx="1" fill={block} />
        <rect x="10" y="2" width="16" height="13" rx="1" fill="var(--cd-surface)" />
        <rect x="28" y="2" width="6" height="13" rx="1" fill={block} />
        <rect x="2" y="17" width="32" height="5" rx="1" fill={accent} fillOpacity="0.85" />
      </svg>
    );
  }
  if (id === 'storyboard') {
    return (
      <svg
        width="36"
        height="24"
        viewBox="0 0 36 24"
        className="shrink-0 rounded border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]"
      >
        <rect x="2" y="2" width="5" height="20" rx="1" fill={block} />
        <rect x="9" y="2" width="13" height="20" rx="1" fill="var(--cd-surface)" />
        <rect x="24" y="2" width="5" height="9" rx="1" fill={accent} fillOpacity="0.85" />
        <rect x="30" y="2" width="4" height="9" rx="1" fill={accent} fillOpacity="0.85" />
        <rect x="24" y="13" width="5" height="9" rx="1" fill={accent} fillOpacity="0.85" />
        <rect x="30" y="13" width="4" height="9" rx="1" fill={accent} fillOpacity="0.85" />
      </svg>
    );
  }
  if (id === 'focus') {
    return (
      <svg
        width="36"
        height="24"
        viewBox="0 0 36 24"
        className="shrink-0 rounded border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]"
      >
        <rect x="2" y="2" width="3" height="15" rx="1" fill={block} />
        <rect x="7" y="2" width="27" height="15" rx="1" fill="var(--cd-surface)" />
        <rect x="2" y="19" width="32" height="3" rx="1" fill={accent} fillOpacity="0.85" />
      </svg>
    );
  }
  return (
    <svg
      width="36"
      height="24"
      viewBox="0 0 36 24"
      className="shrink-0 rounded border border-[var(--cd-border-strong)] bg-[var(--cd-bg)]"
    >
      <rect x="2" y="2" width="8" height="13" rx="1" fill={block} />
      <rect x="12" y="2" width="16" height="13" rx="1" fill="var(--cd-surface)" />
      <rect x="30" y="2" width="4" height="13" rx="1" fill={block} stroke={accent} strokeWidth="0.8" />
      <rect x="2" y="17" width="32" height="5" rx="1" fill={accent} fillOpacity="0.85" />
    </svg>
  );
};

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onRenameProject,
  onOpenProjects,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  fps,
  onChangeFps,
  onionSkinEnabled,
  onToggleOnionSkin,
  showGrid,
  onToggleGrid,
  showSafeZones,
  onToggleSafeZones,
  zoom,
  onZoomChange,
  onFitZoom,
  layout,
  onChangeLayout,
  artTheme,
  onChangeArtTheme,
  fontMood,
  onChangeFontMood,
  workbenchTexture,
  onChangeWorkbenchTexture,
  focusInspectorOpen = false,
  onToggleFocusInspector,
  onOpenSheets,
  onOpenExport,
  onOpenDesktopApp,
  onGoHome,
  saveStatus,
  storageScope = 'browser',
  deviceDirty = false,
  onSaveToPersonalDevice,
  onToggleStorageScope,
}) => {
  const [atmosphereOpen, setAtmosphereOpen] = useState(false);
  const [popoverTab, setPopoverTab] = useState<'theme' | 'layout'>('theme');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!atmosphereOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAtmosphereOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [atmosphereOpen]);

  const currentLayoutLabel =
    LAYOUT_OPTIONS.find((opt) => opt.id === layout)?.label.split(' ')[0] || 'Studio';
  const currentTheme = ART_THEMES.find((t) => t.id === artTheme) || ART_THEMES[0];

  return (
    <header className="min-h-12 py-1.5 bg-[var(--cd-surface)] border-b border-[var(--cd-border)] px-3 flex flex-wrap items-center justify-between gap-2 select-none shrink-0 z-30">
      {/* Zone 1: Book Mark + Folio Title + History */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          title="Back to Animata Book Cover"
          className="flex items-center gap-1.5 pr-2 border-r border-[var(--cd-border)] shrink-0 hover:opacity-85 transition-opacity"
        >
          <BookOpen className="w-4 h-4 text-[var(--cd-accent)] shrink-0" />
          <span className="hidden md:inline font-display font-bold text-sm tracking-tight text-[var(--cd-text)] whitespace-nowrap">
            Animata
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenProjects}
          title="Projects Hub"
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-xs font-medium text-[var(--cd-text)] transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[var(--cd-text-muted)]" />
          <span className="hidden sm:inline">Library</span>
        </button>

        <button
          type="button"
          onClick={onOpenSheets}
          title="Animation Screen Sheets (YouTube, TikTok, Instagram)"
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-xs font-medium text-[var(--cd-text)] transition-colors whitespace-nowrap shrink-0"
        >
          <Monitor className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
          <span className="hidden sm:inline">Sheets</span>
        </button>

        <input
          type="text"
          value={projectName}
          onChange={(e) => onRenameProject(e.target.value)}
          aria-label="Project title"
          title={saveStatus === 'saving' ? 'Saving...' : 'Saved locally'}
          className="font-display bg-transparent hover:bg-[var(--cd-surface-alt)] focus:bg-[var(--cd-surface-alt)] border-b border-[var(--cd-border)] focus:border-[var(--cd-accent)] px-2 py-1 text-xs font-semibold text-[var(--cd-text)] w-24 sm:w-32 xl:w-40 min-w-0 truncate transition-colors"
        />

        <div className="flex items-center gap-0.5 pl-1 border-l border-[var(--cd-border)] shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-md text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Zone 2: Stage Timing, Guides, Zoom, Art Atmosphere & Layout */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cd-surface-alt)] border border-[var(--cd-border)]">
          <label htmlFor="fps-input" className="text-[11px] text-[var(--cd-text-muted)] font-medium">
            FPS
          </label>
          <input
            id="fps-input"
            type="number"
            min={1}
            max={30}
            value={fps}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) onChangeFps(Math.max(1, Math.min(30, v)));
            }}
            className="w-9 bg-transparent text-right font-mono text-xs font-semibold text-[var(--cd-text)] tabular-nums focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 pl-1 border-l border-[var(--cd-border)]">
          <button
            type="button"
            onClick={onToggleOnionSkin}
            title="Toggle Onion Skin (O)"
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap border ${
              onionSkinEnabled
                ? 'bg-[var(--cd-secondary)]/15 text-[var(--cd-secondary)] border-[var(--cd-secondary)]/40'
                : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-transparent'
            }`}
          >
            <Layers2 className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Onion</span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            title="Toggle Stage Grid (G)"
            className={`p-1.5 rounded-md transition-colors border ${
              showGrid
                ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-border-strong)]'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-alt)] border-transparent'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleSafeZones}
            title="Toggle Platform Safe-Zone Guides"
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap border ${
              showSafeZones
                ? 'bg-[var(--cd-accent)]/15 text-[var(--cd-accent)] border-[var(--cd-accent)]/40'
                : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-alt)] border-transparent'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Safe</span>
          </button>

          <div className="hidden sm:flex items-center bg-[var(--cd-surface-alt)] border border-[var(--cd-border)] rounded-md px-1">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(0.2, +(zoom - 0.15).toFixed(2)))}
              title="Zoom Out"
              className="p-1 text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] tabular-nums text-[var(--cd-text)] w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(4, +(zoom + 0.15).toFixed(2)))}
              title="Zoom In"
              className="p-1 text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onFitZoom}
              title="Fit Canvas to Viewport"
              className="p-1 text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border-l border-[var(--cd-border)] ml-0.5 pl-1"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>

          {/* Unified Art Atmosphere, Font & Display Layout Popover */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setAtmosphereOpen((o) => !o)}
              title="Art Theme, Font Atmosphere & Display Layout"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap border ${
                atmosphereOpen
                  ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-accent)]'
                  : 'bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-border)]'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
              <span className="hidden lg:inline">
                {currentTheme.name.split(' ')[0]} · {currentLayoutLabel}
              </span>
              <ChevronDown className="w-3 h-3 text-[var(--cd-text-muted)]" />
            </button>

            {atmosphereOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] rounded-xl shadow-2xl p-2.5 z-50 space-y-3">
                {/* Switcher Tabs: Atmosphere vs Layout */}
                <div className="grid grid-cols-2 gap-1 bg-[var(--cd-bg)] p-1 rounded-lg border border-[var(--cd-border)]">
                  <button
                    type="button"
                    onClick={() => setPopoverTab('theme')}
                    className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      popoverTab === 'theme'
                        ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                        : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                    }`}
                  >
                    Theme & Font
                  </button>
                  <button
                    type="button"
                    onClick={() => setPopoverTab('layout')}
                    className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      popoverTab === 'layout'
                        ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                        : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                    }`}
                  >
                    Studio Layout
                  </button>
                </div>

                {popoverTab === 'theme' ? (
                  <div className="space-y-3">
                    <div>
                      <div className="px-1 pb-1.5 text-[11px] font-semibold text-[var(--cd-text-muted)]">
                        Art Atmosphere
                      </div>
                      <div className="space-y-1">
                        {ART_THEMES.map((theme) => {
                          const active = theme.id === artTheme;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => onChangeArtTheme(theme.id)}
                              className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition-colors border ${
                                active
                                  ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                                  : 'hover:bg-[var(--cd-surface-alt)] border-transparent'
                              }`}
                            >
                              {/* Miniature Art Palette Chip */}
                              <div
                                className="w-9 h-6 rounded border shrink-0 flex overflow-hidden"
                                style={{
                                  borderColor: theme.tokens.borderStrong,
                                  backgroundColor: theme.tokens.bg,
                                }}
                              >
                                <span
                                  className="w-1/2 h-full"
                                  style={{ backgroundColor: theme.tokens.surface }}
                                />
                                <span
                                  className="w-1/4 h-full"
                                  style={{ backgroundColor: theme.tokens.accent }}
                                />
                                <span
                                  className="w-1/4 h-full"
                                  style={{ backgroundColor: theme.tokens.secondary }}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-xs font-semibold text-[var(--cd-text)] truncate">
                                    {theme.name}
                                  </span>
                                  {active && (
                                    <Check className="w-3.5 h-3.5 text-[var(--cd-accent)] shrink-0" />
                                  )}
                                </div>
                                <div className="text-[10px] text-[var(--cd-text-muted)] truncate">
                                  {theme.subtitle}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--cd-border)]">
                      <div className="px-1 pb-1.5 text-[11px] font-semibold text-[var(--cd-text-muted)]">
                        Display Typography
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FONT_MOODS.map((f) => {
                          const active = f.id === fontMood;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => onChangeFontMood(f.id)}
                              className={`p-2 rounded-lg border text-left transition-colors ${
                                active
                                  ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                                  : 'bg-[var(--cd-bg)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                              }`}
                            >
                              <div
                                className="text-xs font-semibold truncate"
                                style={{ fontFamily: f.displayFamily }}
                              >
                                {f.name}
                              </div>
                              <div className="text-[10px] text-[var(--cd-text-faint)] truncate">
                                {f.sample}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--cd-border)]">
                      <div className="px-1 pb-1.5 text-[11px] font-semibold text-[var(--cd-text-muted)]">
                        Workbench Surface
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {WORKBENCH_TEXTURES.map((tex) => {
                          const active = tex.id === workbenchTexture;
                          return (
                            <button
                              key={tex.id}
                              type="button"
                              onClick={() => onChangeWorkbenchTexture(tex.id)}
                              className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                                active
                                  ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)]'
                                  : 'bg-[var(--cd-bg)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                              }`}
                            >
                              {tex.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const active = opt.id === layout;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeLayout(opt.id);
                            setAtmosphereOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition-colors border ${
                            active
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                              : 'hover:bg-[var(--cd-surface-alt)] border-transparent'
                          }`}
                        >
                          <LayoutMiniIcon id={opt.id} active={active} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-xs font-semibold text-[var(--cd-text)]">
                                {opt.label}
                              </span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-[var(--cd-accent)] shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--cd-text-muted)] truncate">
                              {opt.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {layout === 'focus' && onToggleFocusInspector && (
            <button
              type="button"
              onClick={onToggleFocusInspector}
              title="Toggle Layers & Stage Inspector"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap border ${
                focusInspectorOpen
                  ? 'bg-[var(--cd-accent)]/15 text-[var(--cd-accent)] border-[var(--cd-accent)]/50'
                  : 'bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text)] border-[var(--cd-border)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Layers</span>
            </button>
          )}
        </div>
      </div>

      {/* Zone 3: Privacy Scope + Save to Device + Offline + Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <OfflineIndicator inline />
        {onToggleStorageScope && (
          <button
            type="button"
            onClick={onToggleStorageScope}
            title={
              storageScope === 'device-only'
                ? 'Private Mode Active: Not saved in shared browser. Click to allow browser autosave.'
                : 'Saved in this browser. Click to switch to Private Personal-Device Only mode (removes browser copy).'
            }
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              storageScope === 'device-only'
                ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#059669] dark:text-[#34D399]'
                : 'bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
            }`}
          >
            {storageScope === 'device-only' ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Shield className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden xl:inline">
              {storageScope === 'device-only' ? 'Private' : 'Browser'}
            </span>
          </button>
        )}
        {onSaveToPersonalDevice && (
          <button
            type="button"
            onClick={onSaveToPersonalDevice}
            title="Save project file (.animata.json) directly to your personal device (Ctrl+S)"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              deviceDirty && storageScope === 'device-only'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#D97706]'
                : 'bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border-[var(--cd-border)] text-[var(--cd-text)]'
            }`}
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
            <span className="hidden lg:inline">
              {deviceDirty && storageScope === 'device-only' ? 'Save*' : 'Save to Device'}
            </span>
          </button>
        )}
        {onOpenDesktopApp && (
          <button
            type="button"
            onClick={onOpenDesktopApp}
            title="Offline Mode & Windows Desktop App (.exe)"
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)] transition-colors whitespace-nowrap shrink-0"
          >
            <MonitorDown className="w-3.5 h-3.5 text-[var(--cd-secondary)]" />
            <span className="hidden 2xl:inline">App / .exe</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenExport}
          title="Export Video, GIF, Sprite Sheet, PNG Zip, or Project"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
