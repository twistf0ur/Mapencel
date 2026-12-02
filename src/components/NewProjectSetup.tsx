import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Film,
  FolderOpen,
  HardDrive,
  HardDriveDownload,
  Palette,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AnimationProject,
  ArtThemeId,
  FontMoodId,
  ProjectSummary,
  WorkbenchTexture,
  WorkspaceLayout,
} from '../types/animation';
import { SCREEN_SHEET_PRESETS } from '../utils/screenSheets';
import {
  DeviceFileHandleLike,
  deleteProjectFromDB,
  listProjectSummaries,
  loadProjectFromDB,
  openProjectFromNativePicker,
  parseImportedProjectText,
  saveProjectToDB,
  saveProjectToPersonalDevice,
} from '../utils/storage';
import {
  ART_THEMES,
  FONT_MOODS,
  WORKBENCH_TEXTURES,
} from '../utils/themes';

interface NewProjectSetupProps {
  initialPreset?: {
    name?: string;
    width?: number;
    height?: number;
    fps?: number;
    screenSheetId?: string;
    layout?: WorkspaceLayout;
  };
  artTheme: ArtThemeId;
  onChangeArtTheme: (id: ArtThemeId) => void;
  fontMood: FontMoodId;
  onChangeFontMood: (id: FontMoodId) => void;
  workbenchTexture: WorkbenchTexture;
  onChangeWorkbenchTexture: (texture: WorkbenchTexture) => void;
  onBackToLanding: () => void;
  onCreateProject: (params: {
    name: string;
    fps: number;
    width: number;
    height: number;
    backgroundColor: string;
    screenSheetId?: string;
    layout?: WorkspaceLayout;
    storageScope?: 'browser' | 'device-only';
  }) => void;
  onOpenExistingProject: (
    project: AnimationProject,
    layout?: WorkspaceLayout,
    deviceHandle?: DeviceFileHandleLike | null
  ) => void;
  onNotify: (msg: string) => void;
}

export const NewProjectSetup: React.FC<NewProjectSetupProps> = ({
  initialPreset,
  artTheme,
  onChangeArtTheme,
  fontMood,
  onChangeFontMood,
  workbenchTexture,
  onChangeWorkbenchTexture,
  onBackToLanding,
  onCreateProject,
  onOpenExistingProject,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'new' | 'saved'>('new');

  // Form fields: Name, FPS, Window Size
  const [name, setName] = useState<string>(initialPreset?.name || 'Untitled Animation');
  const [fps, setFps] = useState<number>(initialPreset?.fps || 24);
  const [selectedSheetId, setSelectedSheetId] = useState<string>(
    initialPreset?.screenSheetId || 'youtube-hd'
  );
  const [width, setWidth] = useState<number>(initialPreset?.width || 1280);
  const [height, setHeight] = useState<number>(initialPreset?.height || 720);
  const [widthInput, setWidthInput] = useState<string>(String(initialPreset?.width || 1280));
  const [heightInput, setHeightInput] = useState<string>(String(initialPreset?.height || 720));
  const [backgroundColor, setBackgroundColor] = useState<string>('#FAF9F6');
  const [storageScope, setStorageScope] = useState<'browser' | 'device-only'>('browser');

  // Saved projects list for the second tab
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState<boolean>(true);
  const importRef = useRef<HTMLInputElement>(null);
  const privateOpenRef = useRef<HTMLInputElement>(null);

  const refreshSaved = async () => {
    setLoadingSaved(true);
    try {
      const list = await listProjectSummaries();
      setSummaries(list);
    } finally {
      setLoadingSaved(false);
    }
  };

  useEffect(() => {
    refreshSaved();
  }, []);

  // Sync initialPreset if navigated from a specific landing card
  useEffect(() => {
    if (!initialPreset) return;
    if (initialPreset.name) setName(initialPreset.name);
    if (initialPreset.width) {
      setWidth(initialPreset.width);
      setWidthInput(String(initialPreset.width));
    }
    if (initialPreset.height) {
      setHeight(initialPreset.height);
      setHeightInput(String(initialPreset.height));
    }
    if (initialPreset.fps) setFps(initialPreset.fps);
    if (initialPreset.screenSheetId) setSelectedSheetId(initialPreset.screenSheetId);
  }, [initialPreset]);

  const handleSelectSheet = (sheetId: string) => {
    if (sheetId === 'custom') {
      setSelectedSheetId('custom');
      return;
    }
    const preset = SCREEN_SHEET_PRESETS.find((s) => s.id === sheetId);
    if (!preset) return;
    setSelectedSheetId(preset.id);
    setWidth(preset.width);
    setHeight(preset.height);
    setWidthInput(String(preset.width));
    setHeightInput(String(preset.height));
    setFps(preset.fps);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clampedW = Math.max(128, Math.min(3840, Math.round(Number(widthInput) || width || 1280)));
    const clampedH = Math.max(128, Math.min(3840, Math.round(Number(heightInput) || height || 720)));
    onCreateProject({
      name: name.trim() || 'Untitled Animation',
      fps: Math.max(1, Math.min(30, fps || 12)),
      width: clampedW,
      height: clampedH,
      backgroundColor,
      screenSheetId: selectedSheetId === 'custom' ? undefined : selectedSheetId,
      layout: initialPreset?.layout,
      storageScope,
    });
  };

  const handleOpenSaved = async (id: string) => {
    const proj = await loadProjectFromDB(id);
    if (proj) {
      onOpenExistingProject(proj, initialPreset?.layout);
    }
  };

  const handleDuplicateSaved = async (id: string) => {
    const orig = await loadProjectFromDB(id);
    if (!orig) return;
    const now = Date.now();
    const copy: AnimationProject = {
      ...orig,
      id: `proj_${now}`,
      name: `${orig.name} Copy`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProjectToDB(copy);
    await refreshSaved();
    onNotify(`Duplicated "${orig.name}"`);
  };

  const handleDeleteSaved = async (id: string, title: string) => {
    await deleteProjectFromDB(id);
    await refreshSaved();
    onNotify(`Deleted "${title}"`);
  };

  const handleImportJson = async (file: File, keepDeviceOnly = false) => {
    try {
      const text = await file.text();
      const imported = parseImportedProjectText(text, { keepDeviceOnly });
      if (!keepDeviceOnly) {
        await saveProjectToDB(imported);
      }
      onOpenExistingProject(imported, initialPreset?.layout, null);
      onNotify(
        keepDeviceOnly
          ? `Opened private file "${imported.name}" (not stored in shared browser)`
          : `Imported "${imported.name}"`
      );
    } catch (err) {
      onNotify(`Import failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    }
  };

  const handleOpenFromPersonalDevice = async () => {
    try {
      const result = await openProjectFromNativePicker({ keepDeviceOnly: true });
      if (result) {
        onOpenExistingProject(result.project, initialPreset?.layout, result.handle);
        onNotify(`Opened private sketchbook "${result.project.name}" from device`);
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
    privateOpenRef.current?.click();
  };

  const handleSaveCardToDevice = async (id: string) => {
    const proj = await loadProjectFromDB(id);
    if (!proj) return;
    const res = await saveProjectToPersonalDevice(proj, null);
    if (!res.cancelled) {
      onNotify(`Saved "${res.filename}" to your personal device`);
    }
  };

  // Proportional preview box calculations
  const activeSheet = SCREEN_SHEET_PRESETS.find((s) => s.id === selectedSheetId);
  const maxPreviewW = 240;
  const maxPreviewH = 165;
  const previewScale = Math.min(maxPreviewW / Math.max(1, width), maxPreviewH / Math.max(1, height));
  const previewW = Math.max(36, Math.round(width * previewScale));
  const previewH = Math.max(36, Math.round(height * previewScale));

  const textureClass =
    workbenchTexture === 'dots'
      ? 'workbench-dots'
      : workbenchTexture === 'grid'
      ? 'workbench-grid'
      : '';

  return (
    <div className="min-h-screen bg-[var(--cd-bg)] text-[var(--cd-text)] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 border-b border-[var(--cd-border-strong)] bg-[var(--cd-surface)] px-6 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={onBackToLanding}
          className="flex items-center gap-2 text-sm font-medium text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Cover</span>
        </button>

        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[var(--cd-accent)]" />
          <span className="font-display font-bold text-sm tracking-tight text-[var(--cd-text)]">
            Animata Sketchbook Setup
          </span>
        </div>

        <input
          ref={privateOpenRef}
          type="file"
          accept=".json,.animata.json,.celdraft.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportJson(file, true);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => void handleOpenFromPersonalDevice()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)] transition-colors"
        >
          <HardDrive className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
          <span className="hidden sm:inline">Open from Device</span>
        </button>
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${textureClass} py-8 px-4 sm:px-6`}>
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Segmented Tabs: New Folio vs Library */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="inline-flex p-1 rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)]">
              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'new'
                    ? 'bg-[var(--cd-accent)] text-[var(--cd-accent-text)]'
                    : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Sketchbook</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'saved'
                    ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                    : 'text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Saved Folios ({summaries.length})</span>
              </button>
            </div>

            {activeTab === 'saved' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={importRef}
                  type="file"
                  accept=".json,.animata.json,.celdraft.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImportJson(file, false);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleOpenFromPersonalDevice()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--cd-surface)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border-strong)] text-xs font-medium text-[var(--cd-text)]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Open Private File from Device</span>
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--cd-surface)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border-strong)] text-xs font-medium text-[var(--cd-text)]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import to Browser</span>
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: OPEN TWO-PAGE BOOK SETUP SPREAD */}
          {activeTab === 'new' && (
            <div className="p-2.5 sm:p-3 rounded-2xl book-cover-frame">
              <form
                onSubmit={handleSubmit}
                className="relative rounded-xl bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] book-folio-pages overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div
                  aria-hidden="true"
                  className="hidden lg:block pointer-events-none absolute inset-y-0 left-[58.333%] -translate-x-1/2 w-10 book-spine-gutter z-10"
                />

                {/* Left Page: Book Title & Page Size */}
                <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 border-b lg:border-b-0 lg:border-r border-[var(--cd-border)]">
                  <div className="pb-4 border-b border-[var(--cd-border)] flex items-baseline justify-between gap-4">
                    <div>
                      <h1 className="font-display text-xl font-bold text-[var(--cd-text)] mb-1">
                        Title &amp; Page Dimensions
                      </h1>
                      <p className="text-xs text-[var(--cd-text-muted)]">
                        Set your sketchbook title, frame rate, and sheet size before opening the
                        folio.
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--cd-text-faint)] shrink-0">
                      p. i
                    </span>
                  </div>

                  {/* 1. Project Name & Frame Rate */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    <div className="sm:col-span-7">
                      <label
                        htmlFor="new-proj-name"
                        className="block text-xs font-semibold text-[var(--cd-text)] mb-2"
                      >
                        Book / Project Title
                      </label>
                      <input
                        id="new-proj-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Character Walk Cycle"
                        className="w-full bg-[var(--cd-bg)]/45 border border-[var(--cd-border-strong)] focus:border-[var(--cd-accent)] rounded-lg px-3.5 py-2 font-display text-sm text-[var(--cd-text)] outline-none transition-colors"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label
                        htmlFor="new-proj-fps"
                        className="block text-xs font-semibold text-[var(--cd-text)] mb-2"
                      >
                        Flip Rate (FPS)
                      </label>
                      <input
                        id="new-proj-fps"
                        type="number"
                        min={1}
                        max={30}
                        required
                        value={fps}
                        onChange={(e) =>
                          setFps(Math.max(1, Math.min(30, Number(e.target.value) || 12)))
                        }
                        className="w-full bg-[var(--cd-bg)]/45 border border-[var(--cd-border-strong)] focus:border-[var(--cd-accent)] rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums text-[var(--cd-text)] outline-none"
                      />
                      <div className="flex items-center gap-1.5 mt-2">
                        {[12, 15, 24, 30].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => setFps(rate)}
                            className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors ${
                              fps === rate
                                ? 'bg-[var(--cd-secondary)]/20 text-[var(--cd-secondary)] border border-[var(--cd-secondary)]/40'
                                : 'bg-[var(--cd-surface-alt)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] border border-transparent'
                            }`}
                          >
                            {rate}fps
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 2. Page Size Presets */}
                  <div className="pt-4 border-t border-[var(--cd-border)] space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--cd-text)] mb-2">
                        Page Size Preset
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {SCREEN_SHEET_PRESETS.map((sheet) => {
                          const active = selectedSheetId === sheet.id;
                          return (
                            <button
                              key={sheet.id}
                              type="button"
                              onClick={() => handleSelectSheet(sheet.id)}
                              className={`p-2.5 rounded-lg border text-left transition-colors ${
                                active
                                  ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                                  : 'bg-[var(--cd-bg)]/35 border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                              }`}
                            >
                              <div className="text-xs font-semibold text-[var(--cd-text)] truncate">
                                {sheet.name}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--cd-text-muted)] tabular-nums">
                                {sheet.width}×{sheet.height} · {sheet.ratioLabel}
                              </div>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => handleSelectSheet('custom')}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            selectedSheetId === 'custom'
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                              : 'bg-[var(--cd-bg)]/35 border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                          }`}
                        >
                          <div className="text-xs font-semibold text-[var(--cd-text)]">
                            Custom Size
                          </div>
                          <div className="text-[11px] font-mono text-[var(--cd-text-muted)] tabular-nums">
                            Set W × H
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Custom Width x Height & Paper Background */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="new-proj-width"
                          className="block text-[11px] text-[var(--cd-text-muted)] mb-1"
                        >
                          Width (px)
                        </label>
                        <input
                          id="new-proj-width"
                          type="number"
                          min={128}
                          max={3840}
                          value={widthInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setWidthInput(raw);
                            setSelectedSheetId('custom');
                            const parsed = Number(raw);
                            if (Number.isFinite(parsed) && parsed >= 64) {
                              setWidth(Math.min(3840, Math.round(parsed)));
                            }
                          }}
                          onBlur={() => {
                            const clamped = Math.max(
                              128,
                              Math.min(3840, Math.round(Number(widthInput) || width || 1280))
                            );
                            setWidth(clamped);
                            setWidthInput(String(clamped));
                          }}
                          className="w-full bg-[var(--cd-bg)]/45 border border-[var(--cd-border-strong)] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="new-proj-height"
                          className="block text-[11px] text-[var(--cd-text-muted)] mb-1"
                        >
                          Height (px)
                        </label>
                        <input
                          id="new-proj-height"
                          type="number"
                          min={128}
                          max={3840}
                          value={heightInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setHeightInput(raw);
                            setSelectedSheetId('custom');
                            const parsed = Number(raw);
                            if (Number.isFinite(parsed) && parsed >= 64) {
                              setHeight(Math.min(3840, Math.round(parsed)));
                            }
                          }}
                          onBlur={() => {
                            const clamped = Math.max(
                              128,
                              Math.min(3840, Math.round(Number(heightInput) || height || 720))
                            );
                            setHeight(clamped);
                            setHeightInput(String(clamped));
                          }}
                          className="w-full bg-[var(--cd-bg)]/45 border border-[var(--cd-border-strong)] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                          Sheet Paper
                        </label>
                        <div className="flex items-center gap-1.5 h-[34px]">
                          {['#FAF9F6', '#FFFFFF', '#18181B', 'transparent'].map((bg) => (
                            <button
                              key={bg}
                              type="button"
                              onClick={() => setBackgroundColor(bg)}
                              title={bg === 'transparent' ? 'Transparent' : bg}
                              className={`w-6 h-6 rounded border ${
                                bg === 'transparent' ? 'checkerboard-bg' : ''
                              } ${
                                backgroundColor === bg
                                  ? 'border-[var(--cd-accent)] ring-1 ring-[var(--cd-accent)]'
                                  : 'border-[var(--cd-border-strong)]'
                              }`}
                              style={bg !== 'transparent' ? { backgroundColor: bg } : undefined}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Privacy & Storage Location */}
                    <div className="pt-3 border-t border-[var(--cd-border)] space-y-2">
                      <label className="block text-xs font-semibold text-[var(--cd-text)]">
                        Project Privacy &amp; Storage
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setStorageScope('browser')}
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            storageScope === 'browser'
                              ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                              : 'bg-[var(--cd-bg)]/35 border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                          }`}
                        >
                          <div className="text-xs font-semibold text-[var(--cd-text)]">
                            Autosave in This Browser
                          </div>
                          <div className="text-[11px] text-[var(--cd-text-muted)] mt-0.5 leading-snug">
                            Best for your own private device. Keeps work ready when you return.
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStorageScope('device-only')}
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            storageScope === 'device-only'
                              ? 'bg-[#10B981]/10 border-[#10B981]'
                              : 'bg-[var(--cd-bg)]/35 border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cd-text)]">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Private · Personal Device Only</span>
                          </div>
                          <div className="text-[11px] text-[var(--cd-text-muted)] mt-0.5 leading-snug">
                            Never saved in browser storage so others on shared PCs cannot steal it.
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Page: Preview Plate, Binding & Colophon */}
                <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-5 bg-[var(--cd-surface)]">
                  <div className="space-y-4">
                    <div className="pb-4 border-b border-[var(--cd-border)] flex items-center justify-between text-xs font-semibold text-[var(--cd-text-muted)]">
                      <span>Sketchbook Sheet Preview</span>
                      <span className="font-mono text-[11px] text-[var(--cd-text-faint)]">
                        p. ii
                      </span>
                    </div>

                    <div
                      className={`h-44 rounded-lg bg-[var(--cd-bg)]/55 border border-[var(--cd-border)] flex items-center justify-center p-4 ${textureClass}`}
                    >
                      <div
                        className={`relative rounded-[2px] book-page-stack border border-[var(--cd-border-strong)] overflow-hidden ${
                          backgroundColor === 'transparent' ? 'checkerboard-bg' : ''
                        }`}
                        style={{
                          width: previewW,
                          height: previewH,
                          backgroundColor:
                            backgroundColor === 'transparent' ? undefined : backgroundColor,
                        }}
                      >
                        {activeSheet && (
                          <div
                            className="absolute border border-dashed border-[var(--cd-accent)]/75 bg-[var(--cd-secondary)]/10"
                            style={{
                              top: `${activeSheet.safeZone.topPct * 100}%`,
                              right: `${activeSheet.safeZone.rightPct * 100}%`,
                              bottom: `${activeSheet.safeZone.bottomPct * 100}%`,
                              left: `${activeSheet.safeZone.leftPct * 100}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>

                    {/* Binding & Typography */}
                    <div className="rounded-lg border border-[var(--cd-border)] bg-[var(--cd-bg)]/35 p-3 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cd-text)]">
                          <Palette className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
                          <span>Binding &amp; Paper</span>
                        </span>
                        <div className="flex items-center gap-1">
                          {WORKBENCH_TEXTURES.map((tex) => (
                            <button
                              key={tex.id}
                              type="button"
                              onClick={() => onChangeWorkbenchTexture(tex.id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                workbenchTexture === tex.id
                                  ? 'bg-[var(--cd-surface-hover)] text-[var(--cd-text)]'
                                  : 'text-[var(--cd-text-faint)] hover:text-[var(--cd-text)]'
                              }`}
                            >
                              {tex.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {ART_THEMES.map((theme) => {
                          const active = theme.id === artTheme;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => onChangeArtTheme(theme.id)}
                              title={`${theme.name} — ${theme.subtitle}`}
                              className={`relative h-8 rounded border flex overflow-hidden transition-transform ${
                                active
                                  ? 'border-[var(--cd-accent)] ring-1 ring-[var(--cd-accent)] scale-[1.03]'
                                  : 'border-[var(--cd-border-strong)] hover:opacity-90'
                              }`}
                            >
                              <span
                                className="w-1.5 h-full"
                                style={{ backgroundColor: theme.tokens.cover }}
                              />
                              <span
                                className="flex-1 h-full"
                                style={{ backgroundColor: theme.tokens.surface }}
                              />
                              <span
                                className="w-2 h-full"
                                style={{ backgroundColor: theme.tokens.accent }}
                              />
                              {active && (
                                <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                                  <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {FONT_MOODS.map((f) => {
                          const active = f.id === fontMood;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => onChangeFontMood(f.id)}
                              className={`px-2 py-1 rounded border text-left text-[11px] truncate transition-colors ${
                                active
                                  ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)] text-[var(--cd-text)] font-semibold'
                                  : 'bg-[var(--cd-surface)] border-[var(--cd-border)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]'
                              }`}
                              style={{ fontFamily: f.displayFamily }}
                            >
                              {f.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Colophon Spec Summary */}
                    <div className="divide-y divide-[var(--cd-border)] border border-[var(--cd-border)] rounded-lg bg-[var(--cd-bg)]/35 text-xs">
                      <div className="px-3.5 py-2 flex items-center justify-between">
                        <span className="text-[var(--cd-text-muted)]">Title</span>
                        <span className="font-display font-semibold text-[var(--cd-text)] truncate max-w-[180px]">
                          {name.trim() || 'Untitled Animation'}
                        </span>
                      </div>
                      <div className="px-3.5 py-2 flex items-center justify-between">
                        <span className="text-[var(--cd-text-muted)]">Page Size</span>
                        <span className="font-mono text-[var(--cd-text)] tabular-nums">
                          {width} × {height} px
                        </span>
                      </div>
                      <div className="px-3.5 py-2 flex items-center justify-between">
                        <span className="text-[var(--cd-text-muted)]">Flip Rate</span>
                        <span className="font-mono text-[var(--cd-text)] tabular-nums">
                          {fps} FPS
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-[var(--cd-accent-text)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Open Sketchbook &amp; Draw</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: SAVED FOLIOS */}
          {activeTab === 'saved' && (
            <div>
              {loadingSaved ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-48 rounded-xl bg-[var(--cd-surface-alt)] animate-pulse"
                    />
                  ))}
                </div>
              ) : summaries.length === 0 ? (
                <div className="rounded-xl border border-[var(--cd-border-strong)] bg-[var(--cd-surface)] book-folio-pages p-12 text-center">
                  <Film className="w-8 h-8 text-[var(--cd-text-faint)] mx-auto mb-3" />
                  <div className="font-display text-sm font-semibold text-[var(--cd-text)] mb-1">
                    No saved sketchbooks yet
                  </div>
                  <p className="text-xs text-[var(--cd-text-muted)] mb-4">
                    Switch to the New Sketchbook tab to configure your book title and page size.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('new')}
                    className="px-4 py-2 rounded-lg bg-[var(--cd-accent)] text-xs font-semibold text-[var(--cd-accent-text)]"
                  >
                    Create New Sketchbook
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                  {summaries.map((proj) => (
                    <div
                      key={proj.id}
                      className="rounded-xl border border-[var(--cd-border-strong)] hover:border-[var(--cd-accent)] bg-[var(--cd-surface)] book-folio-pages overflow-hidden flex flex-col transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenSaved(proj.id)}
                        className="h-32 w-full bg-[var(--cd-bg)]/50 border-b border-[var(--cd-border)] flex items-center justify-center overflow-hidden"
                      >
                        {proj.thumbnailUrl ? (
                          <img
                            src={proj.thumbnailUrl}
                            alt={proj.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-[var(--cd-text-faint)]">Empty Page</span>
                        )}
                      </button>
                      <div className="p-3.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenSaved(proj.id)}
                          className="min-w-0 text-left flex-1"
                        >
                          <div className="font-display text-sm font-semibold text-[var(--cd-text)] truncate">
                            {proj.name}
                          </div>
                          <div className="text-xs font-mono text-[var(--cd-text-muted)] tabular-nums">
                            {proj.frameCount}p · {proj.fps}fps · {proj.width}×{proj.height}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleSaveCardToDevice(proj.id)}
                            title="Save copy to Personal Device (.animata.json)"
                            className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[var(--cd-accent)]"
                          >
                            <HardDriveDownload className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateSaved(proj.id)}
                            title="Duplicate"
                            className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSaved(proj.id, proj.name)}
                            title="Delete"
                            className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[var(--cd-text-muted)] hover:text-[#F43F5E]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
