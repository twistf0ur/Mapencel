import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  FolderPlus,
  HardDrive,
  HardDriveDownload,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimationProject, ProjectSummary } from '../types/animation';
import {
  DeviceFileHandleLike,
  clearAllProjectsFromDB,
  deleteProjectFromDB,
  listProjectSummaries,
  loadProjectFromDB,
  openProjectFromNativePicker,
  parseImportedProjectText,
  saveProjectToDB,
  saveProjectToPersonalDevice,
} from '../utils/storage';
import { createBlankProject } from '../utils/starterProject';
import { SCREEN_SHEET_PRESETS } from '../utils/screenSheets';

interface ProjectsModalProps {
  activeProjectId: string;
  activeProjectName?: string;
  activeStorageScope?: 'browser' | 'device-only';
  onSelectProject: (project: AnimationProject, deviceHandle?: DeviceFileHandleLike | null) => void;
  onSaveCurrentAndRemoveFromBrowser?: () => Promise<void> | void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  activeProjectId,
  activeProjectName,
  activeStorageScope = 'browser',
  onSelectProject,
  onSaveCurrentAndRemoveFromBrowser,
  onClose,
  onNotify,
}) => {
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewForm, setShowNewForm] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [newName, setNewName] = useState('New Animation');
  const [newSheetId, setNewSheetId] = useState('youtube-hd');
  const [newFps, setNewFps] = useState(24);
  const [newBg, setNewBg] = useState('#FAF9F6');

  const importRef = useRef<HTMLInputElement>(null);
  const privateOpenRef = useRef<HTMLInputElement>(null);

  const refreshList = async () => {
    setLoading(true);
    try {
      const items = await listProjectSummaries();
      setSummaries(items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshList();
  }, []);

  const handleOpen = async (id: string) => {
    const proj = await loadProjectFromDB(id);
    if (proj) {
      onSelectProject(proj);
      onClose();
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const sheet = SCREEN_SHEET_PRESETS.find((p) => p.id === newSheetId) || SCREEN_SHEET_PRESETS[0];
    const proj = createBlankProject(
      newName,
      sheet.width,
      sheet.height,
      newFps,
      newBg,
      sheet.id
    );
    await saveProjectToDB(proj);
    onSelectProject(proj);
    onNotify(`Created "${proj.name}" (${sheet.name})`);
    onClose();
  };

  const handleDuplicate = async (id: string) => {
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
    await refreshList();
    onNotify(`Duplicated "${orig.name}"`);
  };

  const handleDelete = async (id: string, name: string) => {
    if (summaries.length <= 1) {
      onNotify('Keep at least one project in the studio.');
      return;
    }
    await deleteProjectFromDB(id);
    await refreshList();
    onNotify(`Deleted "${name}"`);
  };

  const handleImportJson = async (file: File, keepDeviceOnly = false) => {
    try {
      const text = await file.text();
      const imported = parseImportedProjectText(text, { keepDeviceOnly });
      if (!keepDeviceOnly) {
        await saveProjectToDB(imported);
      }
      onSelectProject(imported, null);
      onNotify(
        keepDeviceOnly
          ? `Opened private file "${imported.name}" (not saved in browser)`
          : `Imported "${imported.name}"`
      );
      onClose();
    } catch (err) {
      onNotify(`Import failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    }
  };

  const handleOpenPrivateFromDevice = async () => {
    try {
      const res = await openProjectFromNativePicker({ keepDeviceOnly: true });
      if (res) {
        onSelectProject(res.project, res.handle);
        onNotify(`Opened private file "${res.project.name}" from device`);
        onClose();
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

  const handleClearAllBrowser = async () => {
    await clearAllProjectsFromDB();
    setConfirmClearAll(false);
    await refreshList();
    onNotify('Cleared all saved projects from this browser');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[85vh] bg-[var(--cd-surface)] border border-[var(--cd-border-strong)] rounded-xl book-folio-pages flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--cd-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--cd-text)]">Studio Library</h2>
            <p className="text-xs text-[var(--cd-text-muted)]">
              Save privately on your personal device or keep quick copies in browser storage.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => void handleOpenPrivateFromDevice()}
              title="Open an .animata.json file privately without storing it in shared browser storage"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)]"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Open from Device</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd-surface-alt)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border)] text-xs font-medium text-[var(--cd-text)]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(!showNewForm)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-xs font-semibold text-[var(--cd-accent-text)]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--cd-text-muted)] hover:text-[var(--cd-text)] hover:bg-[var(--cd-surface-hover)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Personal Device Privacy Bar */}
        <div className="px-5 py-2.5 bg-[var(--cd-bg)]/60 border-b border-[var(--cd-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-[var(--cd-text-muted)]">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>
              {activeStorageScope === 'device-only'
                ? `"${activeProjectName || 'Current project'}" is in Private Device-Only mode (hidden from this browser).`
                : 'On a shared PC? Save your project to your personal drive and remove the browser copy.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onSaveCurrentAndRemoveFromBrowser && activeStorageScope !== 'device-only' && (
              <button
                type="button"
                onClick={async () => {
                  await onSaveCurrentAndRemoveFromBrowser();
                  await refreshList();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--cd-surface)] hover:bg-[var(--cd-surface-hover)] border border-[var(--cd-border-strong)] text-[11px] font-semibold text-[var(--cd-text)]"
              >
                <HardDriveDownload className="w-3.5 h-3.5 text-[var(--cd-accent)]" />
                <span>Save Current to Device &amp; Scrub Browser Copy</span>
              </button>
            )}
            {summaries.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="px-2.5 py-1 rounded-md bg-[var(--cd-surface)] hover:bg-[#F43F5E]/15 border border-[var(--cd-border)] text-[11px] font-medium text-[var(--cd-text-muted)] hover:text-[#F43F5E]"
              >
                Clear Browser List
              </button>
            )}
            {confirmClearAll && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleClearAllBrowser()}
                  className="px-2.5 py-1 rounded-md bg-[#F43F5E] text-white text-[11px] font-semibold"
                >
                  Confirm Scrub All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-md bg-[var(--cd-surface)] border border-[var(--cd-border)] text-[11px] text-[var(--cd-text-muted)]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* New Project Form */}
        {showNewForm && (
          <form
            onSubmit={handleCreate}
            className="p-4 bg-[var(--cd-surface-alt)] border-b border-[var(--cd-border)] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                Project Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border-strong)] rounded-md px-2.5 py-1.5 text-xs text-[var(--cd-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                Screen Sheet
              </label>
              <select
                value={newSheetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNewSheetId(id);
                  const found = SCREEN_SHEET_PRESETS.find((p) => p.id === id);
                  if (found) setNewFps(found.fps);
                }}
                className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border-strong)] rounded-md px-2.5 py-1.5 text-xs text-[var(--cd-text)]"
              >
                {SCREEN_SHEET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.width}×{p.height})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--cd-text-muted)] mb-1">
                Frame Rate (FPS)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={newFps}
                  onChange={(e) => setNewFps(Math.max(1, Math.min(30, Number(e.target.value) || 12)))}
                  className="w-full bg-[var(--cd-bg)] border border-[var(--cd-border-strong)] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--cd-text)]"
                />
                <input
                  type="color"
                  value={newBg}
                  onChange={(e) => setNewBg(e.target.value)}
                  title="Paper Background Color"
                  className="w-9 h-8 rounded bg-transparent border border-[var(--cd-border-strong)] cursor-pointer shrink-0"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-1.5 px-3 rounded-md bg-[var(--cd-accent)] hover:bg-[var(--cd-accent-hover)] text-xs font-semibold text-[var(--cd-accent-text)] flex items-center justify-center gap-1"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="py-1.5 px-2.5 rounded-md bg-[var(--cd-surface)] border border-[var(--cd-border)] text-xs text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Saved Projects Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-lg bg-[var(--cd-surface-alt)] animate-pulse"
                />
              ))}
            </div>
          ) : summaries.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--cd-text-muted)]">
              No saved projects yet. Click New Project to start animating.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {summaries.map((proj) => {
                const isCurrent = proj.id === activeProjectId;
                return (
                  <div
                    key={proj.id}
                    className={`group rounded-xl border overflow-hidden flex flex-col transition-colors ${
                      isCurrent
                        ? 'bg-[var(--cd-surface-alt)] border-[var(--cd-accent)]'
                        : 'bg-[var(--cd-bg)] border-[var(--cd-border)] hover:border-[var(--cd-border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpen(proj.id)}
                      className="h-28 w-full bg-[var(--cd-bg)] border-b border-[var(--cd-border)] overflow-hidden flex items-center justify-center"
                    >
                      {proj.thumbnailUrl ? (
                        <img
                          src={proj.thumbnailUrl}
                          alt={proj.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-[var(--cd-text-faint)]">Blank Canvas</span>
                      )}
                    </button>

                    <div className="p-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpen(proj.id)}
                        className="min-w-0 text-left flex-1"
                      >
                        <div className="font-display text-xs font-semibold text-[var(--cd-text)] truncate">
                          {proj.name}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--cd-text-muted)] tabular-nums">
                          {proj.frameCount}f · {proj.fps}fps · {proj.width}×{proj.height}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleSaveCardToDevice(proj.id)}
                          title="Save to Personal Device (.animata.json)"
                          className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[var(--cd-accent)]"
                        >
                          <HardDriveDownload className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(proj.id)}
                          title="Duplicate"
                          className="p-1.5 rounded hover:bg-[var(--cd-surface-hover)] text-[var(--cd-text-muted)] hover:text-[var(--cd-text)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isCurrent && summaries.length <= 1}
                          onClick={() => handleDelete(proj.id, proj.name)}
                          title="Delete"
                          className="p-1.5 rounded hover:bg-[#F43F5E]/20 text-[var(--cd-text-muted)] hover:text-[#F43F5E] disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
